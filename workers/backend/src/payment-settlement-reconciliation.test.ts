import assert from "node:assert/strict";
import test from "node:test";
import { runGatewayPaymentSettlementReconciliation } from "./payment-settlement-reconciliation.ts";

test("runs a daily gateway settlement comparison against internal payments", async () => {
  const calls: string[] = [];
  const result = await runGatewayPaymentSettlementReconciliation(
    {
      async query(sql) {
        calls.push(sql);
        return {
          rows: [{
            payment_reference: "gw-1",
            amount_minor: "10000",
            fee_minor: "250",
            currency: "PHP",
            settled_at: "2026-12-14T08:00:00.000Z",
          }],
          rowCount: 1,
        };
      },
    },
    {
      async listSettlements() {
        return [
          { paymentReference: "gw-1", amountMinor: 10000, feeMinor: 250, currency: "PHP", settledAt: "2026-12-14T08:01:00.000Z" },
          { paymentReference: "gw-2", amountMinor: 5000, feeMinor: 100, currency: "PHP", settledAt: "2026-12-14T08:02:00.000Z" },
        ];
      },
    },
    new Date("2026-12-15T00:00:00.000Z"),
  );

  assert.equal(calls.length, 1);
  assert.equal(result.internalCount, 1);
  assert.equal(result.gatewayCount, 2);
  assert.deepEqual(result.differences, [
    { paymentReference: "gw-1", differences: [] },
    { paymentReference: "gw-2", differences: ["missing_internal"] },
  ]);
  assert.equal(result.from, "2026-12-14T00:00:00.000Z");
  assert.equal(result.to, "2026-12-15T00:00:00.000Z");
});

test("starts the internal and provider settlement reads concurrently", async () => {
  let internalReadStarted = false;
  let providerReadStarted = false;
  let overlapObserved = false;
  let releaseInternal!: () => void;
  let releaseProvider!: () => void;

  const internalRead = new Promise<void>((resolve) => {
    releaseInternal = resolve;
  });
  const providerRead = new Promise<void>((resolve) => {
    releaseProvider = resolve;
  });

  const run = runGatewayPaymentSettlementReconciliation(
    {
      async query() {
        internalReadStarted = true;
        if (providerReadStarted) overlapObserved = true;
        await internalRead;
        return { rows: [], rowCount: 0 };
      },
    },
    {
      async listSettlements() {
        providerReadStarted = true;
        if (internalReadStarted) overlapObserved = true;
        await providerRead;
        return [];
      },
    },
    new Date("2026-12-15T00:00:00.000Z"),
  );

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(overlapObserved, true);
  releaseInternal();
  releaseProvider();
  await run;
});
