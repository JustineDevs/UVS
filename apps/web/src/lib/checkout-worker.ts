import { readResponseJson } from "./read-response-json";

export type CheckoutLine = { variantId: string; quantity: number };

export type CheckoutTotalsPreview = {
  subtotal: number;
  taxTotal: number;
  shippingTotal: number;
  discountTotal: number;
  total: number;
  currencyCode: string;
  lineSubtotalsByVariantId: Record<string, number>;
  quoteFingerprint: string;
  variantIds: string[];
  productIds: string[];
  shippingOptions?: Array<{
    id: string;
    label: string;
    fee: number;
    currencyCode: string;
  }>;
  shippingServiceability?: {
    serviceable: boolean;
    status: "verified" | "unverified" | "unavailable";
    reason: string | null;
  };
  appliedShippingOptionId?: string | null;
  paymentMethods?: {
    cod: boolean;
    qrph: boolean;
    card: boolean;
  };
};

export type CheckoutResult = { orderId: string; statusName?: string | null; checkoutUrl?: string | null };

async function readJson<T>(response: Response): Promise<T> {
  return readResponseJson(response, {} as T);
}

function errorMessage(payload: { error?: unknown; reason?: unknown }, fallback: string): string {
  if (payload.error === "shipping_unavailable") {
    if (payload.reason === "shipping_rules_not_configured") {
      return "Delivery availability is being configured. Please try again later.";
    }
    if (payload.reason === "destination_not_serviced") {
      return "This delivery address is outside the currently supported delivery zones.";
    }
  }
  return typeof payload.error === "string" && payload.error.trim()
    ? payload.error.trim()
    : fallback;
}

export async function previewCheckoutTotals(input: {
  lines: CheckoutLine[];
  shippingMethodId?: string;
  shippingAddress?: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<CheckoutTotalsPreview> {
  if (typeof window === "undefined")
    throw new Error("Checkout preview must run in the browser.");
  const response = await fetch("/api/checkout/pancake-preview", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      lines: input.lines,
      shippingMethodId: input.shippingMethodId,
      shippingAddress: input.shippingAddress,
    }),
    signal: input.signal,
  });
  const payload = await readJson<
    Partial<CheckoutTotalsPreview> & { error?: unknown; reason?: unknown }
  >(response);
  if (!response.ok)
    throw new Error(errorMessage(payload, "Checkout shipping is unavailable."));
  if (
    typeof payload.total !== "number" ||
    typeof payload.currencyCode !== "string" ||
    typeof payload.quoteFingerprint !== "string"
  )
    throw new Error("Invalid checkout quote.");
  return payload as CheckoutTotalsPreview;
}

export async function startCheckout(input: {
  lines: CheckoutLine[];
  note: string;
  checkoutAttemptKey: string;
  fullName: string;
  phone: string;
  shippingAddress: Record<string, unknown>;
  shippingMethodId: string;
  quoteFingerprint: string;
  paymentMethod: "cod" | "card" | "qrph";
}): Promise<CheckoutResult> {
  if (typeof window === "undefined")
    throw new Error("Checkout must run in the browser.");
  const response = await fetch("/api/checkout/pancake-order", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "Idempotency-Key": input.checkoutAttemptKey,
    },
    body: JSON.stringify({
      lines: input.lines,
      note: input.note,
      paymentMethod: input.paymentMethod === "cod" ? "cod" : "gateway",
      ...(input.paymentMethod === "cod" ? {} : { gatewayMethod: input.paymentMethod }),
      fullName: input.fullName,
      phone: input.phone,
      shippingAddress: input.shippingAddress,
      shippingMethodId: input.shippingMethodId,
      quoteFingerprint: input.quoteFingerprint,
    }),
  });
  const payload = await readJson<Partial<CheckoutResult> & { error?: unknown }>(
    response,
  );
  if (!response.ok || typeof payload.orderId !== "string")
    throw new Error(errorMessage(payload, "Could not place your order."));
  return payload as CheckoutResult;
}
