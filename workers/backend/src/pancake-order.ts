import { PancakeApiError } from "./pancake-catalog.ts";
import {
  executeIdempotently,
  HyperdriveIdempotencyStore,
} from "./idempotency.ts";
import {
  createSimulatedOrder,
  isLocalSimulatedCommerce,
  simulatedOrderResponse,
} from "./stress-commerce.ts";
import { persistPancakeOrderProjection } from "./pancake-order-projection.ts";
import {
  beginPancakeOrderSaga,
  markPancakeOrderExternalCreated,
  markPancakeOrderProjected,
  markPancakeOrderSagaFailed,
} from "./pancake-order-saga.ts";
import { CircuitBreaker, CircuitOpenError } from "./circuit-breaker.ts";
import { hasValidInternalApiKey } from "./internal-api-auth.ts";
import { createHitPayPaymentRequest, type HitPayAddress, type HitPayPaymentMethod, type HitPayPaymentRequest } from "./hitpay.ts";
import { parseShippingProvinceAllowlist } from "./shipping-config.ts";

const DEFAULT_BASE = "https://pos.pages.fm/api/v1";
const MAX_RESPONSE_BYTES = 512 * 1024;
const pancakeOrderCircuit = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 30_000 });

type PancakeOrderAddress = {
  address: string;
  fullName: string;
  phoneNumber: string;
  province: string;
  district: string;
  commune: string;
  postCode: string;
  countryCode: string;
};

type PancakeOrderItem = {
  productId: string;
  variationId: string;
  title?: string;
  quantity: number;
  retailPrice: number;
  discountEachProduct: number;
  isDiscountPercent: boolean;
  isBonusProduct: boolean;
  isWholesale: boolean;
  oneTimeProduct: boolean;
};

export type CreatePancakeOrderInput = {
  shopId: string;
  billFullName: string;
  billPhoneNumber: string;
  billEmail: string;
  items: PancakeOrderItem[];
  shippingAddress: PancakeOrderAddress;
  shippingFee: number;
  totalDiscount: number;
  isFreeShipping: boolean;
  status: number;
  cash: number;
  note: string;
  customId: string;
};

export type PancakeOrderEnv = {
  INTERNAL_API_KEY?: string;
  PANCAKE_POS_API_KEY?: string;
  PANCAKE_SHOP_ID?: string;
  STOREFRONT_PUBLIC_URL?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  PANCAKE_ORDER_CREATION_ENABLED?: string;
  PANCAKE_SHIPPING_FEE_MAJOR?: string;
  PANCAKE_SHIPPING_ALLOWED_PROVINCES?: string;
  PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED?: string;
  PAYMENT_COD_ENABLED?: string;
  PAYMENT_QRPH_ENABLED?: string;
  PAYMENT_CARD_ENABLED?: string;
  HITPAY_API_KEY?: string;
  HITPAY_SALT?: string;
  HITPAY_API_BASE_URL?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  fetch?: typeof fetch;
};

export type CheckoutPaymentMethods = {
  cod: boolean;
  qrph: boolean;
  card: boolean;
};

function enabledFlag(value: string | undefined): boolean {
  return value === undefined || value.trim().toLowerCase() === "true";
}

export function checkoutPaymentMethods(env: PancakeOrderEnv): CheckoutPaymentMethods {
  return {
    cod: enabledFlag(env.PAYMENT_COD_ENABLED),
    qrph: enabledFlag(env.PAYMENT_QRPH_ENABLED),
    card: enabledFlag(env.PAYMENT_CARD_ENABLED),
  };
}

export type PancakeOrderResult = {
  id: string;
  status: number | null;
  statusName: string | null;
  insertedAt: string | null;
  updatedAt: string | null;
};

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

type CheckoutQuoteFingerprintInput = {
  validLines: Array<{ variantId: string; quantity: number }>;
  subtotal: number;
  shippingTotal: number;
  appliedShippingOptionId: string;
  currencyCode: string;
  shippingAddress?: PancakeOrderAddress;
};

export async function createCheckoutQuoteFingerprint(
  input: CheckoutQuoteFingerprintInput,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify({
      validLines: input.validLines,
      subtotal: input.subtotal,
      shippingTotal: input.shippingTotal,
      appliedShippingOptionId: input.appliedShippingOptionId,
      currencyCode: input.currencyCode,
      shippingAddress: input.shippingAddress ?? null,
    })),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function stableUuidFromHash(hash: string): string {
  const hex = hash.padEnd(32, "0").slice(0, 32);
  const variant = ((Number.parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80)
    .toString(16)
    .padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20)}`;
}

type JsonObject = Record<string, unknown>;

async function ensureCodPaymentAttempt(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  input: {
    organizationId: string;
    orderId: string;
    correlationId: string;
    idempotencyKey: string;
    amountMinor: number;
    currency: string;
    providerPayload: Record<string, unknown>;
  },
): Promise<void> {
  await database.query(
    `INSERT INTO public.payment_attempts
      (organization_id, correlation_id, cart_id, order_id, provider, payment_method,
       amount_minor, currency, status, checkout_state, collection_state, risk_state,
       idempotency_key, provider_payload)
     VALUES ($1,$2::uuid,$3,$4,'cod','cod',$5,$6,'awaiting_completion',
       'awaiting_completion','cod_pending','passed',$7,$8::jsonb)
     ON CONFLICT (correlation_id) DO UPDATE SET
       order_id=EXCLUDED.order_id,
       amount_minor=EXCLUDED.amount_minor,
       currency=EXCLUDED.currency,
       updated_at=now()`,
    [
      input.organizationId,
      input.correlationId,
      `pancake:${input.idempotencyKey}`,
      input.orderId,
      input.amountMinor,
      input.currency.toUpperCase(),
      input.idempotencyKey,
      JSON.stringify(input.providerPayload),
    ],
  );
}

async function ensureGatewayPaymentAttempt(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  input: {
    organizationId: string;
    orderId: string;
    correlationId: string;
    idempotencyKey: string;
    amountMinor: number;
    currency: string;
    paymentRequest?: HitPayPaymentRequest;
    name: string;
    email: string;
    phone: string;
    shippingAddress: PancakeOrderAddress;
  },
): Promise<void> {
  await database.query(
    `INSERT INTO public.payment_attempts
      (organization_id, correlation_id, cart_id, order_id, provider, provider_payment_id, payment_method,
       amount_minor, currency, status, checkout_state, collection_state, risk_state,
       idempotency_key, provider_payload)
     VALUES ($1,$2::uuid,$3,$4,'hitpay',$5,'gateway',$6,$7,'awaiting_completion',
       'authorizing','authorizing','passed',$8,$9::jsonb)
     ON CONFLICT (correlation_id) DO UPDATE SET
       order_id=EXCLUDED.order_id,
       provider='hitpay',
       provider_payment_id=EXCLUDED.provider_payment_id,
       amount_minor=EXCLUDED.amount_minor,
       currency=EXCLUDED.currency,
       provider_payload=EXCLUDED.provider_payload,
       updated_at=now()`,
    [
      input.organizationId,
      input.correlationId,
      `pancake:${input.idempotencyKey}`,
      input.orderId,
      input.paymentRequest?.id ?? null,
      input.amountMinor,
      input.currency.toUpperCase(),
      input.idempotencyKey,
      JSON.stringify({
        ...(input.paymentRequest ? {
          provider_reference: input.paymentRequest.id,
          checkout_url: input.paymentRequest.url,
        } : {}),
        payment_reference: input.orderId,
        provider: "hitpay",
        customer: {
          name: input.name,
          email: input.email,
          phone: input.phone,
          address: input.shippingAddress,
        },
      }),
    ],
  );
}

async function markGatewayPaymentAttemptFailed(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  correlationId: string,
  error: unknown,
): Promise<void> {
  await database.query(
    `UPDATE public.payment_attempts
        SET status='failed', checkout_state='failed', collection_state='failed',
            last_error=$2, finalized_at=now(), updated_at=now()
      WHERE correlation_id=$1::uuid AND payment_method='gateway'`,
    [correlationId, (error instanceof Error ? error.message : "hitpay_payment_request_failed").slice(0, 2_000)],
  );
}

async function createGatewayCheckout(
  env: PancakeOrderEnv,
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  input: {
    organizationId: string;
    orderId: string;
    correlationId: string;
    idempotencyKey: string;
    amountMinor: number;
    currency: string;
    email: string;
    name: string;
    phone: string;
    shippingAddress: PancakeOrderAddress;
    paymentMethod: HitPayPaymentMethod;
  },
): Promise<HitPayPaymentRequest> {
  // Reuse a provider request already persisted for this checkout attempt. This
  // prevents a client retry from creating a second HitPay request after the
  // first provider call succeeded but the response was lost in transit.
  const existing = await database.query<{
    provider_payment_id: string | null;
    provider_payload: Record<string, unknown> | null;
  }>(
    `SELECT provider_payment_id, provider_payload
       FROM public.payment_attempts
      WHERE organization_id=$1
        AND idempotency_key=$2
        AND provider='hitpay'
        AND payment_method='gateway'
      ORDER BY created_at DESC
      LIMIT 1`,
    [input.organizationId, input.idempotencyKey],
  );
  const existingRow = existing.rows[0];
  const existingUrl = typeof existingRow?.provider_payload?.checkout_url === "string"
    ? existingRow.provider_payload.checkout_url.trim()
    : "";
  if (existingRow?.provider_payment_id && existingUrl) {
    return {
      id: existingRow.provider_payment_id,
      url: existingUrl,
      amount: String(input.amountMinor / 100),
      currency: input.currency.toUpperCase(),
      reference_number: input.orderId,
      status: "pending",
    };
  }
  await ensureGatewayPaymentAttempt(database, input);
  if (isLocalSimulatedCommerce(env)) {
    const paymentRequest: HitPayPaymentRequest = {
      id: `local-hitpay-${input.orderId}`,
      url: `${(env.STOREFRONT_PUBLIC_URL ?? "http://127.0.0.1:3000").replace(/\/$/u, "")}/checkout?localPayment=1&order=${encodeURIComponent(input.orderId)}`,
      amount: (input.amountMinor / 100).toFixed(2),
      currency: input.currency.toUpperCase(),
      reference_number: input.orderId,
      status: "pending",
    };
    await ensureGatewayPaymentAttempt(database, { ...input, paymentRequest });
    return paymentRequest;
  }
  try {
    const paymentRequest = await createHitPayPaymentRequest(env, {
      amountMinor: input.amountMinor,
      currency: input.currency,
      referenceNumber: input.orderId,
      email: input.email,
      name: input.name,
      phone: input.phone,
      address: toHitPayAddress(input.shippingAddress),
      purpose: `Universal Music Store order ${input.orderId}`,
      orderId: input.orderId,
      paymentMethods: [input.paymentMethod],
    });
    await ensureGatewayPaymentAttempt(database, { ...input, paymentRequest });
    return paymentRequest;
  } catch (error) {
    await markGatewayPaymentAttemptFailed(database, input.correlationId, error);
    throw error;
  }
}

function toHitPayAddress(address: PancakeOrderAddress): HitPayAddress {
  return {
    line1: address.address,
    city: address.commune,
    state: address.province,
    country: address.countryCode.toUpperCase(),
    postal_code: address.postCode,
  };
}

async function reserveCheckoutInventoryHolds(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  organizationId: string,
  idempotencyKey: string,
  lines: Array<{ variantId: string; quantity: number }>,
  byVariation: Map<string, Record<string, unknown>>,
): Promise<void> {
  try {
    for (const line of lines) {
      const row = byVariation.get(line.variantId);
      const available = row?.remain_quantity;
      if (typeof available !== "number" || !Number.isSafeInteger(available)) continue;
      await database.query(
        "SELECT public.reserve_checkout_inventory_hold($1,$2,$3,$4,$5,$6)",
        [organizationId, idempotencyKey, line.variantId, line.quantity, available, 900],
      );
    }
  } catch (error) {
    await database.query(
      "SELECT public.release_checkout_inventory_holds($1,$2)",
      [organizationId, idempotencyKey],
    ).catch(() => undefined);
    throw error;
  }
}

async function commitCheckoutInventoryHolds(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  organizationId: string,
  idempotencyKey: string,
  orderId: string,
): Promise<void> {
  await database.query(
    "SELECT public.commit_checkout_inventory_holds($1,$2,$3)",
    [organizationId, idempotencyKey, orderId],
  );
}

function object(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function required(value: string, name: string): string {
  const normalized = value.trim();
  if (!normalized) throw new PancakeApiError(`${name}_missing`, 400);
  return normalized;
}

async function responseJson(response: Response): Promise<JsonObject> {
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_RESPONSE_BYTES)
    throw new PancakeApiError("pancake_response_too_large", 502);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new PancakeApiError("pancake_invalid_response", 502);
  }
  if (!object(parsed))
    throw new PancakeApiError("pancake_invalid_response", 502);
  return parsed;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function integer(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value)
    ? value
    : null;
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function configuredShippingFee(env: PancakeOrderEnv): number {
  const value = Number(env.PANCAKE_SHIPPING_FEE_MAJOR ?? "0");
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function shippingOptions(env: PancakeOrderEnv) {
  const fee = configuredShippingFee(env);
  return [
    {
      id: "nationwide",
      label: "Nationwide delivery",
      fee,
      currencyCode: "PHP",
    },
  ];
}

export type ShippingServiceability = {
  serviceable: boolean;
  status: "verified" | "unverified" | "unavailable";
  reason: string | null;
};

export function evaluateShippingServiceability(
  env: PancakeOrderEnv,
  address: PancakeOrderAddress,
): ShippingServiceability {
  if (isLocalSimulatedCommerce(env)) {
    return { serviceable: true, status: "verified", reason: "local_simulation" };
  }
  if (env.PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED?.trim().toLowerCase() !== "true") {
    return { serviceable: false, status: "unverified", reason: "shipping_rules_not_configured" };
  }
  const provinces = parseShippingProvinceAllowlist(env.PANCAKE_SHIPPING_ALLOWED_PROVINCES);
  if (!provinces) {
    return { serviceable: false, status: "unverified", reason: "shipping_rules_not_configured" };
  }
  const province = parseShippingProvinceAllowlist(address.province);
  const [provinceValue] = province ?? [];
  if (!province || province.size !== 1 || !provinceValue || !provinces.has(provinceValue)) {
    return { serviceable: false, status: "unavailable", reason: "destination_not_serviced" };
  }
  return { serviceable: true, status: "verified", reason: null };
}

function normalizeShippingAddress(
  address: Record<string, unknown>,
  fallbackName: string,
  fallbackPhone: string,
): PancakeOrderAddress | null {
  const value = (field: string, fallback = ""): string =>
    typeof address[field] === "string"
      ? address[field].trim()
      : fallback;
  const normalized: PancakeOrderAddress = {
    address: value("address"),
    fullName: value("fullName", fallbackName),
    phoneNumber: value("phoneNumber", fallbackPhone),
    province: value("province"),
    district: value("district"),
    commune: value("commune"),
    postCode: value("postCode"),
    countryCode: value("countryCode").toUpperCase(),
  };
  const fields = Object.values(normalized);
  const hasUnsafeText = fields.some((field) => /[\u0000-\u001F\u007F<>]/u.test(field));
  const compactPhone = normalized.phoneNumber.replace(/[()\s-]/gu, "");
  if (
    hasUnsafeText ||
    Object.values(normalized).some((field) => !field) ||
    normalized.countryCode !== "PH" ||
    !/^\d{4}$/u.test(normalized.postCode) ||
    !/^(?:09\d{9}|\+639\d{9})$/u.test(compactPhone)
  )
    return null;
  return normalized;
}

function normalizeCheckoutAddress(
  address: Record<string, unknown>,
  fallbackName: string,
  fallbackPhone: string,
): PancakeOrderAddress | null {
  const line1 = typeof address.line1 === "string" ? address.line1.trim() : "";
  const line2 = typeof address.line2 === "string" ? address.line2.trim() : "";
  const legacyAddress = typeof address.address === "string" ? address.address.trim() : "";
  return normalizeShippingAddress(
    {
      address: [line1, line2].filter(Boolean).join(", ") || legacyAddress,
      fullName: address.fullName,
      phoneNumber: address.phone ?? address.phoneNumber,
      province: address.province,
      district: address.city ?? address.district,
      commune: address.barangay ?? address.commune,
      postCode: address.postalCode ?? address.postCode,
      countryCode: address.country ?? address.countryCode,
    },
    fallbackName,
    fallbackPhone,
  );
}

export async function handlePancakeCheckoutPreviewRequest(
  request: Request,
  database: {
    query<T extends Record<string, unknown>>(
      _sql: string,
      _values?: readonly unknown[],
    ): Promise<{ rows: T[]; rowCount: number | null }>;
  },
  env: PancakeOrderEnv,
): Promise<Response> {
  if (request.method !== "POST")
    return json({ error: "method_not_allowed" }, 405);
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (!organizationId)
    return json({ error: "pancake_checkout_not_configured" }, 503);
  let input: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      return json({ error: "invalid_preview" }, 400);
    input = body as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const rawLines = input.lines;
  if (!Array.isArray(rawLines) || rawLines.length === 0 || rawLines.length > 50)
    return json({ error: "lines_required" }, 400);
  const lines = rawLines.map((line) => {
    if (!line || typeof line !== "object" || Array.isArray(line)) return null;
    const value = line as Record<string, unknown>;
    const variantId =
      typeof value.variantId === "string" ? value.variantId.trim() : "";
    const quantity =
      typeof value.quantity === "number" && Number.isSafeInteger(value.quantity)
        ? value.quantity
        : 0;
    return variantId && quantity > 0 && quantity <= 999
      ? { variantId, quantity }
      : null;
  });
  if (lines.some((line) => !line)) return json({ error: "invalid_lines" }, 400);
  const validLines = lines as Array<{ variantId: string; quantity: number }>;
  const rawAddress = input.shippingAddress;
  if (!rawAddress || typeof rawAddress !== "object" || Array.isArray(rawAddress))
    return json({ error: "shipping_address_required" }, 400);
  const normalizedAddress = normalizeCheckoutAddress(
    rawAddress as Record<string, unknown>,
    typeof input.fullName === "string" ? input.fullName.trim() : "",
    typeof input.phone === "string" ? input.phone.trim() : "",
  );
  if (!normalizedAddress)
    return json({ error: "invalid_shipping_address" }, 400);
  const serviceability = evaluateShippingServiceability(env, normalizedAddress);
  if (!serviceability.serviceable)
    return json({ error: "shipping_unavailable", ...serviceability }, 409);
  const rows = await database.query<Record<string, unknown>>(
    `SELECT pancake_product_id,pancake_variation_id,name,price_major,price_minor_unit_scale,currency_code,remain_quantity,availability FROM public.pancake_catalog_variation_projection WHERE organization_id=$1 AND available=true AND purchase_mapping='mapped' AND pancake_variation_id=ANY($2::text[])`,
    [organizationId, [...new Set(validLines.map((line) => line.variantId))]],
  );
  const byVariation = new Map(
    rows.rows.map((row) => [String(row.pancake_variation_id), row]),
  );
  if (validLines.some((line) => !byVariation.has(line.variantId)))
    return json({ error: "variant_unavailable" }, 409);
  const first = rows.rows[0];
  if (!first) return json({ error: "catalog_unavailable" }, 503);
  const currencyCode = String(first.currency_code ?? "PHP").toUpperCase();
  let subtotal = 0;
  const lineSubtotalsByVariantId: Record<string, number> = {};
  for (const line of validLines) {
    const row = byVariation.get(line.variantId)!;
    const stock =
      row.remain_quantity == null ? null : Number(row.remain_quantity);
    if (stock != null && line.quantity > stock)
      return json({ error: "insufficient_stock" }, 409);
    if (row.availability === "blocked" || row.availability === "unavailable")
      return json({ error: "variant_unavailable" }, 409);
    const amount = Number(row.price_major);
    if (!Number.isFinite(amount) || amount < 0)
      return json({ error: "price_unavailable" }, 503);
    const lineTotal = amount * line.quantity;
    lineSubtotalsByVariantId[line.variantId] = lineTotal;
    subtotal += lineTotal;
  }
  const options = shippingOptions(env);
  const appliedShippingOptionId =
    typeof input.shippingMethodId === "string" &&
    options.some((option) => option.id === input.shippingMethodId)
      ? input.shippingMethodId
      : options[0].id;
  const shippingTotal =
    options.find((option) => option.id === appliedShippingOptionId)?.fee ?? 0;
  const quoteFingerprint = await createCheckoutQuoteFingerprint({ validLines, subtotal, shippingTotal, appliedShippingOptionId, currencyCode, shippingAddress: normalizedAddress });
  return json({
    subtotal,
    taxTotal: 0,
    shippingTotal,
    discountTotal: 0,
    total: subtotal + shippingTotal,
    currencyCode,
    lineSubtotalsByVariantId,
    quoteFingerprint,
    variantIds: validLines.map((line) => line.variantId),
    productIds: validLines.map((line) =>
      String(byVariation.get(line.variantId)!.pancake_product_id),
    ),
    shippingMethodIds: options.map((option) => option.id),
    regionId: null,
    shippingOptions: options,
    appliedShippingOptionId,
    shippingServiceability: serviceability,
    paymentMethods: checkoutPaymentMethods(env),
  });
}

export async function handlePancakeOrderCreateRequest(
  request: Request,
  database: {
    query<T extends Record<string, unknown>>(
      _sql: string,
      _values?: readonly unknown[],
    ): Promise<{ rows: T[]; rowCount: number | null }>;
  },
  env: PancakeOrderEnv,
): Promise<Response> {
  if (request.method !== "POST")
    return json({ error: "method_not_allowed" }, 405);
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  const key = request.headers.get("Idempotency-Key")?.trim();
  if (!organizationId)
    return json({ error: "pancake_checkout_not_configured" }, 503);
  const simulated = isLocalSimulatedCommerce(env);
  if (!simulated) {
    if (!env.INTERNAL_API_KEY?.trim())
      return json({ error: "pancake_order_proxy_not_configured" }, 503);
    if (!hasValidInternalApiKey(request, env.INTERNAL_API_KEY))
      return json({ error: "unauthorized" }, 401);
  }
  if (
    !simulated &&
    env.PANCAKE_ORDER_CREATION_ENABLED?.trim().toLowerCase() !== "true"
  )
    return json({ error: "pancake_order_creation_disabled" }, 503);
  if (!key || key.length > 255)
    return json({ error: "idempotency_key_required" }, 400);
  const raw = await request.text();
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)),
    ),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
  const result = await executeIdempotently(
    new HyperdriveIdempotencyStore(database),
    `pancake-order:${organizationId}:${key}`,
    hash,
    async () => {
      let input: Record<string, unknown>;
      try {
        const body: unknown = JSON.parse(raw);
        if (!body || typeof body !== "object" || Array.isArray(body))
          return json({ error: "invalid_order" }, 400);
        input = body as Record<string, unknown>;
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      const paymentMethod = input.paymentMethod === undefined ? "cod" : input.paymentMethod;
      if (paymentMethod !== "cod" && paymentMethod !== "gateway")
        return json({ error: "invalid_payment_method" }, 400);
      const gatewayMethodInput = input.gatewayMethod;
      const rawLines = input.lines;
      const fullName =
        typeof input.fullName === "string" ? input.fullName.trim() : "";
      const phone = typeof input.phone === "string" ? input.phone.trim() : "";
      const email =
        typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
      const address = input.shippingAddress;
      if (
        !Array.isArray(rawLines) ||
        rawLines.length === 0 ||
        rawLines.length > 50 ||
        !fullName ||
        !phone ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        !address ||
        typeof address !== "object" ||
        Array.isArray(address)
      )
        return json({ error: "required_order_fields_missing" }, 400);
      if (
        paymentMethod === "gateway" &&
        gatewayMethodInput !== "qrph" &&
        gatewayMethodInput !== "card"
      )
        return json({ error: "invalid_gateway_method" }, 400);
      const paymentMethods = checkoutPaymentMethods(env);
      const selectedMethodEnabled =
        paymentMethod === "cod"
          ? paymentMethods.cod
          : gatewayMethodInput === "qrph"
            ? paymentMethods.qrph
            : paymentMethods.card;
      if (!selectedMethodEnabled)
        return json({ error: "payment_method_disabled" }, 409);
      const gatewayMethod = gatewayMethodInput === "qrph" ? "qrph_netbank" : "card_cybersource";
      const lines = rawLines
        .map((line) =>
          line && typeof line === "object" && !Array.isArray(line)
            ? (line as Record<string, unknown>)
            : null,
        )
        .flatMap((line) => {
          const variantId =
            typeof line?.variantId === "string" ? line.variantId.trim() : "";
          const quantity =
            typeof line?.quantity === "number" &&
            Number.isSafeInteger(line.quantity)
              ? line.quantity
              : 0;
          return variantId && quantity > 0 && quantity <= 999
            ? [{ variantId, quantity }]
            : [];
        });
      if (lines.length !== rawLines.length)
        return json({ error: "invalid_lines" }, 400);
      const rows = await database.query<Record<string, unknown>>(
        "SELECT shop_id,pancake_product_id,pancake_variation_id,name,price_major,remain_quantity,availability FROM public.pancake_catalog_variation_projection WHERE organization_id=$1 AND available=true AND purchase_mapping='mapped' AND pancake_variation_id=ANY($2::text[])",
        [organizationId, [...new Set(lines.map((line) => line.variantId))]],
      );
      const byVariation = new Map(
        rows.rows.map((row) => [String(row.pancake_variation_id), row]),
      );
      if (lines.some((line) => !byVariation.has(line.variantId)))
        return json({ error: "variant_unavailable" }, 409);
      const items: PancakeOrderItem[] = [];
      for (const line of lines) {
        const row = byVariation.get(line.variantId)!;
        const stock =
          row.remain_quantity == null ? null : Number(row.remain_quantity);
        if (stock != null && line.quantity > stock)
          return json({ error: "insufficient_stock" }, 409);
        if (
          row.availability === "blocked" ||
          row.availability === "unavailable"
        )
          return json({ error: "variant_unavailable" }, 409);
        const retailPrice = Number(row.price_major);
        if (!Number.isFinite(retailPrice) || retailPrice < 0)
          return json({ error: "price_unavailable" }, 503);
        items.push({
          productId: String(row.pancake_product_id),
          variationId: line.variantId,
          title:
            typeof row.name === "string" && row.name.trim()
              ? row.name.trim()
              : "Music item",
          quantity: line.quantity,
          retailPrice,
          discountEachProduct: 0,
          isDiscountPercent: false,
          isBonusProduct: false,
          isWholesale: false,
          oneTimeProduct: false,
        });
      }
      const configuredOptions = shippingOptions(env);
      const requestedShippingMethod =
        typeof input.shippingMethodId === "string"
          ? input.shippingMethodId
          : "nationwide";
      const selectedShipping = configuredOptions.find(
        (option) => option.id === requestedShippingMethod,
      );
      if (!selectedShipping)
        return json({ error: "shipping_method_not_supported" }, 400);
      const normalizedAddress = normalizeCheckoutAddress(
        address as Record<string, unknown>,
        fullName,
        phone,
      );
      if (!normalizedAddress)
        return json({ error: "invalid_shipping_address" }, 400);
      const serviceability = evaluateShippingServiceability(env, normalizedAddress);
      if (!serviceability.serviceable)
        return json({ error: "shipping_unavailable", ...serviceability }, 409);
      const subtotal = items.reduce(
        (sum, item) => sum + item.retailPrice * item.quantity,
        0,
      );
      const expectedQuoteFingerprint = await createCheckoutQuoteFingerprint({
        validLines: lines,
        subtotal,
        shippingTotal: selectedShipping.fee,
        appliedShippingOptionId: selectedShipping.id,
        currencyCode: "PHP",
        shippingAddress: normalizedAddress,
      });
      const submittedQuoteFingerprint =
        typeof input.quoteFingerprint === "string"
          ? input.quoteFingerprint.trim()
          : "";
      if (!simulated && !submittedQuoteFingerprint)
        return json({ error: "checkout_quote_required" }, 400);
      if (
        submittedQuoteFingerprint &&
        submittedQuoteFingerprint !== expectedQuoteFingerprint
      )
        return json({ error: "checkout_quote_changed" }, 409);
      const shopId = String(rows.rows[0]?.shop_id ?? "");
      const codRisk = await database.query<{ failed_delivery_count: number }>(
        `SELECT count(*)::integer AS failed_delivery_count
         FROM public.delivery_logistics_shipments
         WHERE customer_email=$1 AND status='returned'`,
        [email],
      );
      if (Number(codRisk.rows[0]?.failed_delivery_count ?? 0) >= 3) {
        return json({ error: "cod_unavailable", reason: "delivery_risk" }, 409);
      }
      await reserveCheckoutInventoryHolds(database, organizationId, key, lines, byVariation as Map<string, Record<string, unknown>>);
      const simulatedOrder = simulated
        ? createSimulatedOrder({
            idempotencyKey: key,
            requestHash: hash,
            email,
            fullName,
            phone,
            shippingAddress: normalizedAddress,
            items: items.map((item) => ({
              id: item.variationId,
              title: item.title || "Music item",
              quantity: item.quantity,
              unit_price: item.retailPrice,
              thumbnail: null,
            })),
            total:
              items.reduce(
                (sum, item) => sum + item.retailPrice * item.quantity,
                0,
              ) + selectedShipping.fee,
            currency: "PHP",
            paymentMethod,
            customerEmailHash: await sha256Hex(email),
            storeId: shopId,
          })
        : null;
      if (simulatedOrder?.conflict)
        return json({ error: "idempotency_key_reused" }, 409);
      if (simulated) {
        const order = simulatedOrder?.order;
        if (!order) return json({ error: "pancake_order_unavailable" }, 503);
        const amountMinor = Math.round((items.reduce((sum, item) => sum + item.retailPrice * item.quantity, 0) + selectedShipping.fee) * 100);
        const paymentRequest = paymentMethod === "gateway"
          ? await createGatewayCheckout(env, database, {
              organizationId,
              orderId: order.id,
              correlationId: stableUuidFromHash(hash),
              idempotencyKey: key,
              amountMinor,
              currency: "PHP",
              email,
              name: fullName,
              phone,
              shippingAddress: normalizedAddress,
              paymentMethod: gatewayMethod,
            })
          : null;
        if (paymentRequest && order) {
          order.paymentRequestId = paymentRequest.id;
        }
        if (paymentMethod === "cod") {
          await ensureCodPaymentAttempt(database, {
            organizationId,
            orderId: order.id,
            correlationId: stableUuidFromHash(hash),
            idempotencyKey: key,
            amountMinor,
            currency: "PHP",
            providerPayload: { source: "storefront", simulated: true },
          });
        }
        await commitCheckoutInventoryHolds(database, organizationId, key, order.id);
        return json(
          { orderId: order.id, ...simulatedOrderResponse(order), checkoutUrl: paymentRequest?.url ?? null },
          201,
        );
      }
      let saga;
      try {
        saga = await beginPancakeOrderSaga(database, {
          organizationId,
          idempotencyKey: key,
          requestHash: hash,
          command: {
            email,
            fullName,
            phone,
            lines,
            shippingAddress: normalizedAddress,
            shippingMethodId: selectedShipping.id,
            paymentMethod,
          },
        });
      } catch (error) {
        if (error instanceof Error && error.message === "pancake_order_saga_conflict")
          return json({ error: "idempotency_key_reused" }, 409);
        throw error;
      }
      const projectionInput = {
        organizationId,
        shopId,
        externalOrderId: "",
        idempotencyKey: key,
        customerEmail: email,
        customerName: fullName,
        customerPhone: phone,
        paymentMethod: paymentMethod as "cod" | "gateway",
        pancakeStatus: null as number | null,
        pancakeStatusName: null as string | null,
        currencyCode: "PHP",
        items: items.map((item) => ({
          id: item.variationId,
          title: item.title ?? "Music item",
          quantity: item.quantity,
          unitPrice: item.retailPrice,
        })),
        shippingAddress: normalizedAddress,
        shippingFee: selectedShipping.fee,
        totalDiscount: 0,
        metadata: { payment_method: paymentMethod, source: "storefront" },
      };
      if (saga.externalOrderId) {
        const amountMinor = Math.round((items.reduce((sum, item) => sum + item.retailPrice * item.quantity, 0) + selectedShipping.fee) * 100);
        const paymentRequest = paymentMethod === "gateway"
          ? await createGatewayCheckout(env, database, {
              organizationId,
              orderId: saga.externalOrderId,
              correlationId: saga.id,
              idempotencyKey: key,
              amountMinor,
              currency: "PHP",
              email,
              name: fullName,
              phone,
              shippingAddress: normalizedAddress,
              paymentMethod: gatewayMethod,
            })
          : null;
        if (paymentMethod === "cod") {
          await ensureCodPaymentAttempt(database, {
            organizationId,
            orderId: saga.externalOrderId,
            correlationId: saga.id,
            idempotencyKey: key,
            amountMinor,
            currency: "PHP",
            providerPayload: { source: "storefront", reconciled: true },
          });
        }
        await commitCheckoutInventoryHolds(database, organizationId, key, saga.externalOrderId);
        if (saga.state !== "projected") {
          await persistPancakeOrderProjection(database, {
            ...projectionInput,
            externalOrderId: saga.externalOrderId,
            pancakeStatus: saga.externalStatus,
            pancakeStatusName: saga.externalStatusName,
            rawPayload: {
              order_id: saga.externalOrderId,
              status: saga.externalStatus,
              status_name: saga.externalStatusName,
              reconciled: true,
            },
          });
          await markPancakeOrderProjected(database, {
            organizationId,
            sagaId: saga.id,
            externalOrderId: saga.externalOrderId,
          });
        }
        return json(
          {
            orderId: saga.externalOrderId,
            status: saga.externalStatus,
            statusName: saga.externalStatusName,
            checkoutUrl: paymentRequest?.url ?? null,
          },
          201,
        );
      }
      const order = await createPancakeOrder(env, {
        shopId,
        billFullName: fullName,
        billPhoneNumber: phone,
        billEmail: email,
        items,
        shippingAddress: normalizedAddress,
        shippingFee: selectedShipping.fee,
        totalDiscount: 0,
        isFreeShipping: selectedShipping.fee === 0,
        status: 0,
        cash: 0,
        note: typeof input.note === "string" ? input.note.slice(0, 2_000) : "",
        customId: `uvs-${key}`,
      });
      await markPancakeOrderExternalCreated(database, {
        organizationId,
        sagaId: saga.id,
        externalOrderId: order.id,
        status: order.status,
        statusName: order.statusName,
      });
      const amountMinor = Math.round((items.reduce((sum, item) => sum + item.retailPrice * item.quantity, 0) + selectedShipping.fee) * 100);
      const paymentRequest = paymentMethod === "gateway"
        ? await createGatewayCheckout(env, database, {
            organizationId,
            orderId: order.id,
            correlationId: saga.id,
            idempotencyKey: key,
            amountMinor,
              currency: "PHP",
              email,
              name: fullName,
              phone,
              shippingAddress: normalizedAddress,
              paymentMethod: gatewayMethod,
          })
        : null;
      if (paymentMethod === "cod") {
        await ensureCodPaymentAttempt(database, {
          organizationId,
          orderId: order.id,
          correlationId: saga.id,
          idempotencyKey: key,
          amountMinor,
          currency: "PHP",
          providerPayload: { source: "storefront", pancakeStatus: order.status },
        });
      }
      await commitCheckoutInventoryHolds(database, organizationId, key, order.id);
      try {
        await persistPancakeOrderProjection(database, {
          ...projectionInput,
          externalOrderId: order.id,
          pancakeStatus: order.status,
          pancakeStatusName: order.statusName,
          rawPayload: {
            order_id: order.id,
            status: order.status,
            status_name: order.statusName,
          },
          sourceCreatedAt: order.insertedAt,
          sourceUpdatedAt: order.updatedAt,
        });
        await markPancakeOrderProjected(database, {
          organizationId,
          sagaId: saga.id,
          externalOrderId: order.id,
        });
      } catch (error) {
        await markPancakeOrderSagaFailed(database, {
          organizationId,
          sagaId: saga.id,
          error: error instanceof Error ? error.message : "projection_failed",
        });
        throw error;
      }
      return json(
        {
          orderId: order.id,
          status: order.status,
          statusName: order.statusName,
          checkoutUrl: paymentRequest?.url ?? null,
        },
        201,
      );
    },
  );
  return result.response;
}

function result(body: JsonObject): PancakeOrderResult {
  const id =
    [body.id, body.order_id, body.orderId]
      .find((value) => text(String(value ?? "")))
      ?.toString()
      .trim() ?? "";
  if (!id) throw new PancakeApiError("pancake_response_missing_order", 502);
  return {
    id,
    status: integer(body.status),
    statusName: text(body.status_name ?? body.statusName),
    insertedAt: text(body.inserted_at ?? body.insertedAt),
    updatedAt: text(body.updated_at ?? body.updatedAt),
  };
}

export async function createPancakeOrder(
  env: PancakeOrderEnv,
  input: CreatePancakeOrderInput,
): Promise<PancakeOrderResult> {
  const configuredShop = env.PANCAKE_SHOP_ID?.trim();
  if (!configuredShop) throw new PancakeApiError("pancake_shop_not_configured", 503);
  if (input.shopId.trim() !== configuredShop) throw new PancakeApiError("pancake_shop_not_allowed", 403);
  const apiKey = required(env.PANCAKE_POS_API_KEY ?? "", "pancake_api_key");
  const shopId = required(input.shopId, "pancake_shop_id");
  if (!input.items.length)
    throw new PancakeApiError("pancake_order_items_missing", 400);
  if (
    !input.items.every(
      (item) => item.quantity > 0 && Number.isSafeInteger(item.quantity),
    )
  ) {
    throw new PancakeApiError("pancake_order_quantity_invalid", 400);
  }
  const url = new URL(
    `${DEFAULT_BASE}/shops/${encodeURIComponent(shopId)}/orders`,
  );
  url.searchParams.set("api_key", apiKey);
  const body = {
    shop_id: shopId,
    bill_full_name: required(input.billFullName, "pancake_bill_full_name"),
    bill_phone_number: required(
      input.billPhoneNumber,
      "pancake_bill_phone_number",
    ),
    bill_email: required(input.billEmail, "pancake_bill_email"),
    items: input.items.map((item) => ({
      product_id: required(item.productId, "pancake_product_id"),
      variation_id: required(item.variationId, "pancake_variation_id"),
      quantity: item.quantity,
      discount_each_product: item.discountEachProduct,
      is_discount_percent: item.isDiscountPercent,
      is_bonus_product: item.isBonusProduct,
      is_wholesale: item.isWholesale,
      one_time_product: item.oneTimeProduct,
      variation_info: { retail_price: item.retailPrice },
    })),
    shipping_address: {
      address: required(
        input.shippingAddress.address,
        "pancake_shipping_address",
      ),
      full_name: required(
        input.shippingAddress.fullName,
        "pancake_shipping_full_name",
      ),
      phone_number: required(
        input.shippingAddress.phoneNumber,
        "pancake_shipping_phone_number",
      ),
      province: required(
        input.shippingAddress.province,
        "pancake_shipping_province",
      ),
      district: required(
        input.shippingAddress.district,
        "pancake_shipping_district",
      ),
      commune: required(
        input.shippingAddress.commune,
        "pancake_shipping_commune",
      ),
      post_code: required(
        input.shippingAddress.postCode,
        "pancake_shipping_post_code",
      ),
      country_code: required(
        input.shippingAddress.countryCode,
        "pancake_shipping_country_code",
      ),
    },
    shipping_fee: input.shippingFee,
    total_discount: input.totalDiscount,
    is_free_shipping: input.isFreeShipping,
    status: input.status,
    cash: input.cash,
    note: input.note,
    custom_id: required(input.customId, "pancake_custom_id"),
  };
  let response: Response;
  try {
    response = await pancakeOrderCircuit.execute(
      async () => {
        const upstream = await (env.fetch ?? fetch)(url, {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify(body),
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        });
        const retryable = upstream.status === 429 || upstream.status >= 500;
        if (retryable) {
          await upstream.body?.cancel();
          throw new PancakeApiError("pancake_order_retryable", upstream.status, true);
        }
        return upstream;
      },
      (error) => error instanceof PancakeApiError ? error.transient : true,
    );
  } catch (error) {
    if (error instanceof CircuitOpenError) throw new PancakeApiError("pancake_order_circuit_open", 503, true);
    if (error instanceof PancakeApiError) throw error;
    throw new PancakeApiError("pancake_order_unavailable", 503, true);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new PancakeApiError(
      "pancake_order_rejected",
      response.status,
      false,
    );
  }
  return result(await responseJson(response));
}
