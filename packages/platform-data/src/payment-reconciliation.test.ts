import assert from "node:assert/strict";
import test from "node:test";
import {
  isAuthorizingPaymentStale,
  paymentStateFromGatewayEvent,
  reconcileGatewaySettlement,
  reconcileGatewaySettlementBatch,
} from "./payment-reconciliation.js";

test("maps verified gateway events to unified payment states", () => {
  assert.equal(
    paymentStateFromGatewayEvent({
      eventId: "evt-1",
      type: "captured",
      paymentReference: "pay-1",
      occurredAt: new Date().toISOString(),
    }),
    "captured",
  );
  assert.equal(
    paymentStateFromGatewayEvent({
      eventId: "evt-2",
      type: "settled",
      paymentReference: "pay-1",
      occurredAt: new Date().toISOString(),
    }),
    "settled",
  );
});

test("identifies authorizing payments past the recovery window", () => {
  const now = new Date("2026-12-14T12:00:00.000Z");
  assert.equal(isAuthorizingPaymentStale("2026-12-14T11:40:00.000Z", now), true);
  assert.equal(isAuthorizingPaymentStale("2026-12-14T11:55:00.000Z", now), false);
});

test("reports settlement differences without treating COD as a gateway payment", () => {
  assert.deepEqual(
    reconcileGatewaySettlement(
      { method: "cod", paymentReference: "pay-1", amountMinor: 1_000, currency: "PHP" },
      { paymentReference: "pay-1", amountMinor: 900, feeMinor: 0, currency: "PHP", settledAt: "2026-12-14T12:00:00.000Z" },
    ).differences,
    ["missing_internal", "amount_mismatch"],
  );
});

test("reconciles both missing internal and missing gateway settlement rows", () => {
  const result = reconcileGatewaySettlementBatch(
    [{ method: "gateway", paymentReference: "pay-1", amountMinor: 1000, currency: "PHP", feeMinor: 50 }],
    [{ paymentReference: "pay-2", amountMinor: 500, feeMinor: 10, currency: "PHP", settledAt: "2026-01-01T00:00:00Z" }],
  );
  assert.deepEqual(result, [
    { paymentReference: "pay-1", differences: ["missing_gateway"] },
    { paymentReference: "pay-2", differences: ["missing_internal"] },
  ]);
});
