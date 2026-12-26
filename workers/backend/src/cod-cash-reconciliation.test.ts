import assert from "node:assert/strict";
import test from "node:test";
import { runCodCashReconciliation } from "./cod-cash-reconciliation.ts";

test("reconciles COD collection and courier remittance with variances", async () => {
  const statements: string[] = [];
  const result = await runCodCashReconciliation(
    {
      async query(sql) {
        statements.push(sql);
        return {
          rows: [
            { payment_attempt_id: "payment-1", order_id: "order-1", shipment_id: "shipment-1", expected_amount_minor: "299100", collected_amount_minor: "299100", remitted_amount_minor: "299100" },
            { payment_attempt_id: "payment-2", order_id: "order-2", shipment_id: "shipment-2", expected_amount_minor: "199900", collected_amount_minor: "199900", remitted_amount_minor: "0" },
          ],
          rowCount: 2,
        };
      },
    },
    "org-1",
    { from: new Date("2026-12-01T00:00:00.000Z"), to: new Date("2026-12-02T00:00:00.000Z") },
  );
  assert.match(statements[0], /delivery_courier_cash_ledger/);
  assert.equal(result.inspected, 2);
  assert.equal(result.reconciled, 1);
  assert.equal(result.pendingRemittance, 1);
  assert.equal(result.variances[0].varianceMinor, 199900);
});
