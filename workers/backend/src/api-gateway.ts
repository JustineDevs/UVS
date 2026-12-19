const HOP_BY_HOP_HEADERS = new Set([
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade",
]);

const PRIVATE_RESPONSE_HEADERS = new Set([
  "authorization", "proxy-authorization", "set-cookie", "server", "via",
  "x-powered-by", "x-api-key", "x-business-api-key", "x-supabase-api-key",
  "x-hitpay-signature", "x-pancake-api-key",
]);

function isPrivateResponseHeader(name: string): boolean {
  const normalized = name.toLowerCase();
  return PRIVATE_RESPONSE_HEADERS.has(normalized) ||
    normalized.startsWith("x-envoy-") || normalized.startsWith("x-amz-") ||
    normalized.startsWith("x-pancake-") || normalized.startsWith("x-hitpay-");
}

/** Copy only safe response metadata across the BFF boundary. */
export function sanitizeGatewayHeaders(source: Headers, origin?: string | null): Headers {
  const headers = new Headers();
  source.forEach((value, key) => {
    const normalized = key.toLowerCase();
    if (!HOP_BY_HOP_HEADERS.has(normalized) && !isPrivateResponseHeader(normalized)) headers.set(key, value);
  });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.append("Vary", "Origin");
  }
  return headers;
}

const PRIVATE_PAYLOAD_KEY = /^(?:api[_-]?key|authorization|token|access[_-]?token|refresh[_-]?token|id[_-]?token|secret|password|signature|private[_-]?key|webhook[_-]?secret|headers)$/i;

/** Remove credentials and vendor transport details before returning a vendor record. */
function sanitizeGatewayPayload(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeGatewayPayload);
  if (!value || typeof value !== "object") return value;
  const output: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (PRIVATE_PAYLOAD_KEY.test(key)) continue;
    output[key] = sanitizeGatewayPayload(child);
  }
  return output;
}

/** Map common Pancake collection envelopes to the admin contract's record payload. */
export function mapPancakeGatewayPayload(value: unknown): unknown {
  const sanitized = sanitizeGatewayPayload(value);
  if (!sanitized || typeof sanitized !== "object" || Array.isArray(sanitized)) return sanitized;
  const row = sanitized as Record<string, unknown>;
  for (const key of ["data", "items", "orders", "customers", "products", "variations", "warehouses", "inventory_histories", "order_source", "order_tags", "e_invoices", "employees"]) {
    if (Array.isArray(row[key])) return row[key];
  }
  return sanitized;
}
