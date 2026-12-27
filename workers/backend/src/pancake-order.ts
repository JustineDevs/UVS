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
import { hasValidInternalApiKey } from "./internal-api-auth.ts";
import { parseShippingProvinceAllowlist } from "./shipping-config.ts";
import { claimSandboxMutationOrderSlot, sandboxMutationPermitKey, sandboxOrderPrefix } from "./external-mutation-safety.ts";
import { pancakeCatalogHealthError } from "./pancake-catalog.ts";
import {
  createGatewayCheckout,
  recordCodPaymentAttempt,
} from "./pancake-payment-attempts.ts";
import {
  createPancakeOrder,
  type CreatePancakeOrderInput,
  type PancakeOrderAddress,
  type PancakeOrderEnv,
  type PancakeOrderItem,
  type PancakeOrderResult,
} from "./pancake-order-client.ts";

export { createPancakeOrder } from "./pancake-order-client.ts";

async function pancakeCheckoutCatalogHealth(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  organizationId: string,
  env: PancakeOrderEnv,
): Promise<string | null> {
  if (isLocalSimulatedCommerce(env)) return null;
  const binding = await database.query<{ reconcile_status?: string | null; reconcile_completed_at?: string | null }>(
    "SELECT reconcile_status,reconcile_completed_at FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND enabled=true ORDER BY shop_id LIMIT 1",
    [organizationId],
  );
  if (!binding.rows[0]) return null;
  return pancakeCatalogHealthError(env, binding.rows[0]);
}

export type CheckoutPaymentMethods = {
  cod: boolean;
  qrph: boolean;
  card: boolean;
};

const MAX_CHECKOUT_BODY_BYTES = 64 * 1024;

async function readCheckoutJson(
  request: Request,
): Promise<{ value: unknown; tooLarge: boolean; valid: boolean; raw: string }> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_CHECKOUT_BODY_BYTES) {
    return { value: null, tooLarge: true, valid: false, raw: "" };
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_CHECKOUT_BODY_BYTES) {
    return { value: null, tooLarge: true, valid: false, raw: "" };
  }
  try {
    return { value: JSON.parse(raw || "null"), tooLarge: false, valid: true, raw };
  } catch {
    return { value: null, tooLarge: false, valid: false, raw };
  }
}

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

function safeInventoryQuantity(value: unknown): number | null {
  if (typeof value === "number")
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  if (typeof value !== "string" || !/^\d+$/u.test(value.trim())) return null;
  const quantity = Number(value.trim());
  return Number.isSafeInteger(quantity) && quantity >= 0 ? quantity : null;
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
      const available = safeInventoryQuantity(row?.remain_quantity);
      if (available == null) continue;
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

async function releaseCheckoutInventoryHolds(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  organizationId: string,
  idempotencyKey: string,
): Promise<void> {
  await database.query(
    "SELECT public.release_checkout_inventory_holds($1,$2)",
    [organizationId, idempotencyKey],
  );
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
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
  const catalogHealthError = await pancakeCheckoutCatalogHealth(database, organizationId, env);
  if (catalogHealthError) return json({ error: catalogHealthError }, 503);
  const parsed = await readCheckoutJson(request);
  if (parsed.tooLarge) return json({ error: "payload_too_large" }, 413);
  if (!parsed.valid || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value))
    return json({ error: "invalid_preview" }, 400);
  const input = parsed.value as Record<string, unknown>;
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
  if (new Set(validLines.map((line) => line.variantId)).size !== validLines.length)
    return json({ error: "duplicate_variant_lines" }, 400);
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
    `SELECT v.pancake_product_id,v.pancake_variation_id,v.name,v.price_major,v.price_minor_unit_scale,v.currency_code,
            GREATEST(COALESCE(v.remain_quantity, 0) - COALESCE(checkout_holds.reserved_quantity, 0), 0) AS remain_quantity,v.availability
       FROM public.pancake_catalog_variation_projection v
       JOIN public.pancake_catalog_shop_bindings b ON b.organization_id=v.organization_id AND b.shop_id=v.shop_id AND b.enabled=true AND b.reconcile_status='completed'
       LEFT JOIN (
         SELECT h.organization_id,h.variant_id,COALESCE(SUM(h.quantity), 0) AS reserved_quantity
         FROM public.checkout_inventory_holds h
         WHERE h.organization_id=$1 AND h.variant_id=ANY($2::text[]) AND h.status='active' AND h.expires_at > now()
         GROUP BY h.organization_id,h.variant_id
       ) checkout_holds ON checkout_holds.organization_id=v.organization_id AND checkout_holds.variant_id=v.pancake_variation_id
      WHERE v.organization_id=$1 AND v.available=true AND v.purchase_mapping='mapped' AND v.pancake_variation_id=ANY($2::text[])`,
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
    const stock = safeInventoryQuantity(row.remain_quantity);
    if (stock == null) return json({ error: "inventory_unavailable" }, 503);
    if (line.quantity > stock)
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
  const parsed = await readCheckoutJson(request);
  if (parsed.tooLarge) return json({ error: "payload_too_large" }, 413);
  if (!parsed.valid) return json({ error: "invalid_json" }, 400);
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value))
    return json({ error: "invalid_order" }, 400);
  const raw = parsed.raw;
  const input = parsed.value as Record<string, unknown>;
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
  const catalogHealthError = await pancakeCheckoutCatalogHealth(database, organizationId, env);
  if (catalogHealthError) return json({ error: catalogHealthError }, 503);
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
  if (new Set(lines.map((line) => line.variantId)).size !== lines.length)
    return json({ error: "duplicate_variant_lines" }, 400);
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
      const gatewayMethod = gatewayMethodInput === "qrph" ? "qrph_netbank" : "card_cybersource";
      const rows = await database.query<Record<string, unknown>>(
        `SELECT v.shop_id,v.pancake_product_id,v.pancake_variation_id,v.name,v.price_major,
                GREATEST(COALESCE(v.remain_quantity, 0) - COALESCE(checkout_holds.reserved_quantity, 0), 0) AS remain_quantity,v.availability
           FROM public.pancake_catalog_variation_projection v
           JOIN public.pancake_catalog_shop_bindings b ON b.organization_id=v.organization_id AND b.shop_id=v.shop_id AND b.enabled=true AND b.reconcile_status='completed'
           LEFT JOIN (
             SELECT h.organization_id,h.variant_id,COALESCE(SUM(h.quantity), 0) AS reserved_quantity
             FROM public.checkout_inventory_holds h
             WHERE h.organization_id=$1 AND h.variant_id=ANY($2::text[]) AND h.status='active' AND h.expires_at > now()
             GROUP BY h.organization_id,h.variant_id
           ) checkout_holds ON checkout_holds.organization_id=v.organization_id AND checkout_holds.variant_id=v.pancake_variation_id
          WHERE v.organization_id=$1 AND v.available=true AND v.purchase_mapping='mapped' AND v.pancake_variation_id=ANY($2::text[])`,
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
        const stock = safeInventoryQuantity(row.remain_quantity);
        if (stock == null) return json({ error: "inventory_unavailable" }, 503);
        if (line.quantity > stock)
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
      // Claim the one-order sandbox permit before creating any saga or
      // inventory-hold rows. Concurrent sandbox attempts must fail without
      // leaving reservations behind for an order that can never reach POS.
      const sandboxPermitKey = simulated ? null : await sandboxMutationPermitKey(env);
      if (sandboxPermitKey) {
        let claimed = false;
        try {
          claimed = await claimSandboxMutationOrderSlot(database, env);
        } catch {
          return json({ error: "sandbox_mutation_safety_unavailable" }, 503);
        }
        if (!claimed) return json({ error: "sandbox_order_limit_reached" }, 409);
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
          await recordCodPaymentAttempt(database, {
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
        await releaseCheckoutInventoryHolds(database, organizationId, key).catch(() => undefined);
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
          await recordCodPaymentAttempt(database, {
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
      let order: PancakeOrderResult;
      try {
        order = await createPancakeOrder(
          sandboxPermitKey
            ? { ...env, UVS_STRESS_SANDBOX_ORDER_SLOT_CLAIMED: "1" }
            : env,
          {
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
            customId: `${sandboxOrderPrefix(env) ?? "uvs-"}${key}`,
          },
        );
      } catch (error) {
        await markPancakeOrderSagaFailed(database, {
          organizationId,
          sagaId: saga.id,
          error: error instanceof Error ? error.message : "pancake_order_create_failed",
        }).catch(() => undefined);
        await releaseCheckoutInventoryHolds(database, organizationId, key).catch(() => undefined);
        throw error;
      }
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
        await recordCodPaymentAttempt(database, {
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
