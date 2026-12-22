import type { WorkerDatabaseClient } from "./database.ts";

export type GatewaySettlementRow = {
  paymentReference: string;
  amountMinor: number;
  feeMinor: number;
  currency: string;
  settledAt: string;
};

export type GatewaySettlementProvider = {
  listSettlements(input: { from: Date; to: Date }): Promise<GatewaySettlementRow[]>;
};

export type SettlementDifference =
  | "missing_internal"
  | "missing_gateway"
  | "amount_mismatch"
  | "fee_mismatch"
  | "currency_mismatch";

export type SettlementReconciliationResult = {
  paymentReference: string;
  differences: SettlementDifference[];
};

export type SettlementReconciliationRun = {
  ok: true;
  from: string;
  to: string;
  internalCount: number;
  gatewayCount: number;
  differences: SettlementReconciliationResult[];
};

type InternalSettlementRow = {
  payment_reference: string;
  amount_minor: number | string;
  fee_minor: number | string | null;
  currency: string;
  settled_at: string;
};

function compareSettlement(
  internal: InternalSettlementRow | null,
  gateway: GatewaySettlementRow | null,
): SettlementReconciliationResult {
  const paymentReference = gateway?.paymentReference ?? internal?.payment_reference ?? "unknown";
  const differences: SettlementDifference[] = [];
  if (!internal) differences.push("missing_internal");
  if (!gateway) differences.push("missing_gateway");
  if (internal && gateway) {
    if (Number(internal.amount_minor) !== gateway.amountMinor) differences.push("amount_mismatch");
    if (Number(internal.fee_minor ?? 0) !== gateway.feeMinor) differences.push("fee_mismatch");
    if (internal.currency.toUpperCase() !== gateway.currency.toUpperCase()) differences.push("currency_mismatch");
  }
  return { paymentReference, differences };
}

/** Runs the daily provider reconciliation once a concrete gateway adapter is supplied. */
export async function runGatewayPaymentSettlementReconciliation(
  database: Pick<WorkerDatabaseClient, "query">,
  provider: GatewaySettlementProvider,
  now = new Date(),
): Promise<SettlementReconciliationRun> {
  const to = new Date(now);
  const from = new Date(to.getTime() - 24 * 60 * 60 * 1_000);
  const [internal, gateway] = await Promise.all([
    database.query<InternalSettlementRow>(
      `SELECT COALESCE(pa.provider_payment_id, pa.provider_payload->>'provider_reference', pa.provider_payload->>'payment_reference') AS payment_reference,
            pa.amount_minor,
            (SELECT CASE WHEN plt.metadata->>'fee_minor' ~ '^[0-9]+$'
                         THEN (plt.metadata->>'fee_minor')::bigint END
               FROM public.payment_ledger_transactions plt
              WHERE plt.payment_attempt_id=pa.id
                AND plt.event_type='gateway.settled'
              ORDER BY plt.created_at DESC LIMIT 1) AS fee_minor,
            pa.currency,
            COALESCE(pa.settled_at, pa.updated_at) AS settled_at
       FROM public.payment_attempts pa
      WHERE pa.payment_method='gateway'
        AND pa.collection_state IN ('captured','settled')
        AND COALESCE(pa.settled_at, pa.updated_at) >= $1
        AND COALESCE(pa.settled_at, pa.updated_at) < $2
        AND COALESCE(pa.provider_payment_id, pa.provider_payload->>'provider_reference', pa.provider_payload->>'payment_reference') IS NOT NULL`,
      [from.toISOString(), to.toISOString()],
    ),
    provider.listSettlements({ from, to }),
  ]);
  const gatewayByReference = new Map(gateway.map((row) => [row.paymentReference, row]));
  const internalByReference = new Map(internal.rows.map((row) => [row.payment_reference, row]));
  const differences = internal.rows.map((row) => compareSettlement(row, gatewayByReference.get(row.payment_reference) ?? null));
  for (const row of gateway) {
    if (!internalByReference.has(row.paymentReference)) differences.push(compareSettlement(null, row));
  }
  return {
    ok: true,
    from: from.toISOString(),
    to: to.toISOString(),
    internalCount: internal.rows.length,
    gatewayCount: gateway.length,
    differences,
  };
}
