import type { WorkerDatabaseClient } from "./database.ts";

export type CodCashReconciliationRow = {
  paymentAttemptId: string;
  orderId: string;
  shipmentId: string;
  expectedAmountMinor: number;
  collectedAmountMinor: number;
  remittedAmountMinor: number;
  varianceMinor: number;
  status: "missing_collection" | "pending_remittance" | "reconciled" | "over_remitted";
};

export type CodCashReconciliationResult = {
  from: string;
  to: string;
  inspected: number;
  reconciled: number;
  pendingRemittance: number;
  variances: CodCashReconciliationRow[];
};

type ReconciliationRow = {
  payment_attempt_id: string;
  order_id: string;
  shipment_id: string;
  expected_amount_minor: number | string;
  collected_amount_minor: number | string;
  remitted_amount_minor: number | string;
};

function classify(expected: number, collected: number, remitted: number): CodCashReconciliationRow["status"] {
  if (remitted > expected) return "over_remitted";
  if (collected >= expected && remitted >= expected) return "reconciled";
  if (collected > 0) return "pending_remittance";
  return "missing_collection";
}

/** Compares COD receivables with courier collection/remittance ledger rows. */
export async function runCodCashReconciliation(
  database: Pick<WorkerDatabaseClient, "query">,
  organizationId: string,
  window: { from: Date; to: Date },
): Promise<CodCashReconciliationResult> {
  const from = window.from.toISOString();
  const to = window.to.toISOString();
  const result = await database.query<ReconciliationRow>(
    `SELECT pa.id::text AS payment_attempt_id,
            pa.order_id,
            shipment.id::text AS shipment_id,
            pa.amount_minor AS expected_amount_minor,
            COALESCE(SUM(CASE WHEN cash.direction='collect' THEN round(cash.amount * 100) ELSE 0 END), 0)::bigint AS collected_amount_minor,
            COALESCE(SUM(CASE WHEN cash.direction='remit' THEN round(cash.amount * 100) ELSE 0 END), 0)::bigint AS remitted_amount_minor
     FROM public.payment_attempts pa
     JOIN public.delivery_logistics_shipments shipment
       ON shipment.order_id = pa.order_id
      AND shipment.organization_id = pa.organization_id
     LEFT JOIN public.delivery_courier_cash_ledger cash
       ON cash.shipment_id = shipment.id
      AND cash.tenant_key = COALESCE(shipment.tenant_key, 'default')
      AND cash.created_at >= $2::timestamptz
      AND cash.created_at < $3::timestamptz
     WHERE pa.organization_id = $1
       AND pa.payment_method = 'cod'
       AND pa.amount_minor IS NOT NULL
       AND pa.created_at < $3::timestamptz
       AND (pa.collection_state IN ('collected','settled') OR cash.id IS NOT NULL)
     GROUP BY pa.id, pa.order_id, shipment.id
     ORDER BY shipment.id, pa.created_at DESC`,
    [organizationId.trim(), from, to],
  );

  const rows = result.rows.map((row) => {
    const expectedAmountMinor = Number(row.expected_amount_minor);
    const collectedAmountMinor = Number(row.collected_amount_minor);
    const remittedAmountMinor = Number(row.remitted_amount_minor);
    return {
      paymentAttemptId: row.payment_attempt_id,
      orderId: row.order_id,
      shipmentId: row.shipment_id,
      expectedAmountMinor,
      collectedAmountMinor,
      remittedAmountMinor,
      varianceMinor: expectedAmountMinor - remittedAmountMinor,
      status: classify(expectedAmountMinor, collectedAmountMinor, remittedAmountMinor),
    } satisfies CodCashReconciliationRow;
  });

  return {
    from,
    to,
    inspected: rows.length,
    reconciled: rows.filter((row) => row.status === "reconciled").length,
    pendingRemittance: rows.filter((row) => row.status === "pending_remittance").length,
    variances: rows.filter((row) => row.status !== "reconciled"),
  };
}
