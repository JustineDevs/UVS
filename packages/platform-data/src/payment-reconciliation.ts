import type { PaymentMethod, PaymentState } from "./payment-service.js";

export type GatewayWebhookEvent = {
  eventId: string;
  type: "authorized" | "captured" | "settled" | "failed" | "cancelled" | "refunded";
  paymentReference: string;
  occurredAt: string;
};

export type GatewaySettlementRow = {
  paymentReference: string;
  amountMinor: number;
  feeMinor: number;
  currency: string;
  settledAt: string;
};

export type PaymentReconciliationDifference =
  | "missing_internal"
  | "missing_gateway"
  | "amount_mismatch"
  | "fee_mismatch"
  | "currency_mismatch";

export type PaymentReconciliationResult = {
  paymentReference: string;
  differences: PaymentReconciliationDifference[];
};

export type GatewaySettlementProvider = {
  listSettlements(_input: { from: Date; to: Date }): Promise<GatewaySettlementRow[]>;
};

const GATEWAY_EVENT_STATES: Record<GatewayWebhookEvent["type"], PaymentState> = {
  authorized: "authorized",
  captured: "captured",
  settled: "settled",
  failed: "failed",
  cancelled: "cancelled",
  refunded: "refunded",
};

export function paymentStateFromGatewayEvent(event: GatewayWebhookEvent): PaymentState {
  return GATEWAY_EVENT_STATES[event.type];
}

export function isAuthorizingPaymentStale(
  updatedAt: string,
  now = new Date(),
  timeoutMs = 15 * 60 * 1_000,
): boolean {
  const timestamp = Date.parse(updatedAt);
  return Number.isFinite(timestamp) && now.getTime() - timestamp >= timeoutMs;
}

export function reconcileGatewaySettlement(
  internal: {
    method: PaymentMethod;
    paymentReference: string;
    amountMinor: number;
    currency: string;
    feeMinor?: number | null;
  } | null,
  gateway: GatewaySettlementRow | null,
): PaymentReconciliationResult {
  const paymentReference = gateway?.paymentReference ?? internal?.paymentReference ?? "unknown";
  const differences: PaymentReconciliationDifference[] = [];
  if (!internal) differences.push("missing_internal");
  if (!gateway) differences.push("missing_gateway");
  if (internal && gateway) {
    if (internal.method !== "gateway") differences.push("missing_internal");
    if (internal.amountMinor !== gateway.amountMinor) differences.push("amount_mismatch");
    if (internal.currency.toUpperCase() !== gateway.currency.toUpperCase()) differences.push("currency_mismatch");
    if (internal.feeMinor != null && internal.feeMinor !== gateway.feeMinor) differences.push("fee_mismatch");
  }
  return { paymentReference, differences: [...new Set(differences)] };
}

/** Compares a provider settlement report to the internal gateway ledger by reference. */
export function reconcileGatewaySettlementBatch(
  internal: Array<{
    method: PaymentMethod;
    paymentReference: string;
    amountMinor: number;
    currency: string;
    feeMinor?: number | null;
  }>,
  gateway: GatewaySettlementRow[],
): PaymentReconciliationResult[] {
  const gatewayByReference = new Map(gateway.map((row) => [row.paymentReference, row]));
  const internalByReference = new Map(internal.map((row) => [row.paymentReference, row]));
  const results = internal.map((row) => reconcileGatewaySettlement(row, gatewayByReference.get(row.paymentReference) ?? null));
  for (const row of gateway) {
    if (!internalByReference.has(row.paymentReference)) results.push(reconcileGatewaySettlement(null, row));
  }
  return results;
}
