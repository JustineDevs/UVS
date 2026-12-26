import { handleGatewayWebhookRequest, type GatewayWebhookAdapter } from "./gateway-webhooks.ts";
import type { WorkerDatabaseClient } from "./database.ts";
import { assertExternalMutationAllowed, type ExternalMutationSafetyEnv } from "./external-mutation-safety.ts";

const DEFAULT_HITPAY_API_BASE_URL = "https://api.hit-pay.com";

export type HitPayEnv = ExternalMutationSafetyEnv & {
  HITPAY_API_KEY?: string;
  HITPAY_SALT?: string;
  HITPAY_API_BASE_URL?: string;
  STOREFRONT_PUBLIC_URL?: string;
  fetch?: typeof fetch;
};

export type HitPayPaymentRequest = {
  id: string;
  url: string;
  amount: string;
  currency: string;
  reference_number: string;
  status: string;
};

export type HitPayPaymentStatus = {
  id: string;
  status: string;
  amount: string;
  currency: string;
  reference_number: string;
};

export type HitPayPaymentMethod = "card_cybersource" | "qrph_netbank";

export type HitPayAddress = {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  country: string;
  postal_code: string;
};

function required(value: string | undefined, name: string): string {
  const normalized = value?.trim() ?? "";
  if (!normalized) throw new Error(`${name}_not_configured`);
  return normalized;
}

function apiBaseUrl(env: HitPayEnv): string {
  return (env.HITPAY_API_BASE_URL?.trim() || DEFAULT_HITPAY_API_BASE_URL).replace(/\/$/, "");
}

function amountMajor(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error("invalid_payment_amount");
  return (amountMinor / 100).toFixed(2);
}

function asPaymentRequest(value: unknown): HitPayPaymentRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("hitpay_invalid_response");
  const body = value as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!id || !url) throw new Error("hitpay_payment_request_missing_checkout");
  return {
    id,
    url,
    amount: String(body.amount ?? ""),
    currency: String(body.currency ?? ""),
    reference_number: String(body.reference_number ?? ""),
    status: String(body.status ?? "pending"),
  };
}

export async function getHitPayPaymentRequest(
  env: HitPayEnv,
  requestId: string,
): Promise<HitPayPaymentStatus> {
  // Provider reads can still leak local synthetic IDs or consume live quotas;
  // enforce the same environment boundary at the adapter as provider writes.
  assertExternalMutationAllowed(env, "hitpay");
  const apiKey = required(env.HITPAY_API_KEY, "hitpay_api_key");
  const normalizedId = requestId.trim();
  if (!normalizedId) throw new Error("hitpay_payment_request_id_missing");
  const response = await (env.fetch ?? fetch)(
    `${apiBaseUrl(env)}/v1/payment-requests/${encodeURIComponent(normalizedId)}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-BUSINESS-API-KEY": apiKey,
        "X-Requested-With": "XMLHttpRequest",
      },
      signal: AbortSignal.timeout(10_000),
    },
  );
  const raw = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new Error(`hitpay_invalid_response:${response.status}`);
  }
  if (!response.ok || !body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error(`hitpay_payment_status_failed:${response.status}`);
  }
  const value = body as Record<string, unknown>;
  return {
    id: String(value.id ?? normalizedId),
    status: String(value.status ?? "pending").toLowerCase(),
    amount: String(value.amount ?? ""),
    currency: String(value.currency ?? ""),
    reference_number: String(value.reference_number ?? ""),
  };
}

export async function createHitPayPaymentRequest(
  env: HitPayEnv,
  input: {
    amountMinor: number;
    currency: string;
    referenceNumber: string;
    email: string;
    name: string;
    phone: string;
    address: HitPayAddress;
    purpose: string;
    orderId: string;
    paymentMethods?: HitPayPaymentMethod[];
  },
): Promise<HitPayPaymentRequest> {
  assertExternalMutationAllowed(env, "hitpay");
  const apiKey = required(env.HITPAY_API_KEY, "hitpay_api_key");
  const storefrontUrl = required(env.STOREFRONT_PUBLIC_URL, "storefront_public_url").replace(/\/$/, "");
  const form = new URLSearchParams();
  form.set("amount", amountMajor(input.amountMinor));
  form.set("currency", input.currency.toUpperCase());
  form.set("email", input.email);
  form.set("name", input.name);
  form.set("phone", input.phone);
  form.set("address[line1]", input.address.line1);
  form.set("address[line2]", input.address.line2 ?? "");
  form.set("address[city]", input.address.city);
  form.set("address[state]", input.address.state);
  form.set("address[country]", input.address.country);
  form.set("address[postal_code]", input.address.postal_code);
  form.set("purpose", input.purpose.slice(0, 255));
  form.set("reference_number", input.referenceNumber);
  form.set("redirect_url", `${storefrontUrl}/account/orders/${encodeURIComponent(input.orderId)}?payment=hitpay`);
  for (const method of input.paymentMethods ?? ["card_cybersource"]) {
    form.append("payment_methods[]", method);
  }

  const response = await (env.fetch ?? fetch)(`${apiBaseUrl(env)}/v1/payment-requests`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "X-BUSINESS-API-KEY": apiKey,
      "X-Requested-With": "XMLHttpRequest",
    },
    body: form,
    signal: AbortSignal.timeout(10_000),
  });
  const raw = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new Error(`hitpay_invalid_response:${response.status}`);
  }
  if (!response.ok) throw new Error(`hitpay_payment_request_failed:${response.status}`);
  return asPaymentRequest(body);
}

async function timingSafeEqualHex(left: string, right: string): Promise<boolean> {
  const a = left.trim().toLowerCase();
  const b = right.trim().toLowerCase();
  if (!a || a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

async function hmacHex(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function minorAmount(value: unknown): number | null {
  if (typeof value === "string") {
    const amount = Number(value.trim());
    return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) : null;
  }
  // HitPay's payment-request webhook examples use major-unit strings, while
  // some event payloads expose a JSON number. Both are major units.
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
  }
  return null;
}

export function createHitPayWebhookAdapter(env: HitPayEnv): GatewayWebhookAdapter {
  return {
    provider: "hitpay",
    async verify(request, rawBody) {
      const signature = request.headers.get("Hitpay-Signature");
      const salt = env.HITPAY_SALT?.trim();
      if (!signature || !salt) return false;
      const eventObject = request.headers.get("Hitpay-Event-Object");
      if (eventObject && eventObject !== "payment_request") return false;
      return timingSafeEqualHex(await hmacHex(rawBody, salt), signature);
    },
    parse(rawBody) {
      let value: unknown;
      try {
        value = JSON.parse(rawBody);
      } catch {
        return null;
      }
      if (!value || typeof value !== "object" || Array.isArray(value)) return null;
      const body = value as Record<string, unknown>;
      const id = typeof body.id === "string" ? body.id.trim() : "";
      const reference = typeof body.reference_number === "string" ? body.reference_number.trim() : "";
      const status = String(body.status ?? "").toLowerCase();
      const type = status === "completed" || status === "succeeded"
        ? "captured"
        : status === "failed"
          ? "failed"
          : status === "cancelled" || status === "canceled"
            ? "cancelled"
          : status === "refunded"
              ? "refunded"
              : null;
      if (!id || !reference || !type) return null;
      const payment = Array.isArray(body.payments) && body.payments[0] && typeof body.payments[0] === "object"
        ? body.payments[0] as Record<string, unknown>
        : null;
      // HitPay's payment-request payload uses the payment request id as `id`.
      // Include the state transition and payment id so a failed event followed
      // by a completed event is not incorrectly deduplicated as one event.
      const eventId = [
        id,
        status,
        typeof body.updated_at === "string" ? body.updated_at : "",
        typeof payment?.id === "string" ? payment.id : "",
      ].filter(Boolean).join(":");
      return {
        eventId,
        type,
        paymentReference: reference,
        amountMinor: minorAmount(payment?.amount ?? body.amount),
        currency: typeof payment?.currency === "string" ? payment.currency : typeof body.currency === "string" ? body.currency : null,
        occurredAt: typeof body.updated_at === "string" ? body.updated_at : null,
        metadata: {
          hitpay_payment_request_id: id,
          hitpay_payment_id: typeof payment?.id === "string" ? payment.id : null,
          hitpay_fee: payment?.fees ?? null,
          hitpay_payment_type: payment?.payment_type ?? null,
        },
      };
    },
  };
}

export async function handleHitPayWebhookRequest(
  request: Request,
  database: Pick<WorkerDatabaseClient, "query">,
  organizationId: string,
  env: HitPayEnv,
): Promise<Response> {
  return handleGatewayWebhookRequest(request, database, organizationId, createHitPayWebhookAdapter(env));
}
