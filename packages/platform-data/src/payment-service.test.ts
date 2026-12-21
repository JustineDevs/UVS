import assert from "node:assert/strict";
import test from "node:test";
import {
  assessCodEligibility,
  assertPaymentStateTransition,
  createCodPaymentAdapter,
  createGatewayPaymentAdapter,
  createPaymentService,
  ledgerPostingForPayment,
} from "./payment-service.js";

test("keeps COD pending until collection and then supports settlement", async () => {
    const service = createPaymentService([createCodPaymentAdapter()]);
    const payment = await service.initiate("cod", {
      paymentId: "pay-1",
      orderId: "order-1",
      amountMinor: 299100,
      currency: "PHP",
      idempotencyKey: "checkout-1",
    });
    assert.equal(payment.state, "cod_pending");
    const collected = await service.adapter("cod")!.capture!(payment);
    assert.equal(collected.state, "collected");
    assertPaymentStateTransition(collected.state, "settled");
});

test("routes gateway creation through an injected transport", async () => {
    let called = 0;
    const transport = {
      createPayment: async () => {
        called += 1;
        return {
        providerReference: "gateway-1",
        clientToken: "client-token",
        };
      },
    };
    const service = createPaymentService([createGatewayPaymentAdapter(transport)]);
    const payment = await service.initiate("gateway", {
      paymentId: "pay-2",
      orderId: "order-2",
      amountMinor: 1000,
      currency: "PHP",
      idempotencyKey: "checkout-2",
    });
    assert.equal(payment.state, "authorizing");
    assert.equal(payment.clientToken, "client-token");
    assert.equal(called, 1);
});

test("routes gateway refunds through the adapter and preserves partial amount", async () => {
    let refunded = 0;
    const service = createPaymentService([createGatewayPaymentAdapter({
      createPayment: async () => ({ providerReference: "gateway-ref" }),
      refundPayment: async (_reference, amountMinor) => { refunded = amountMinor; },
    })]);
    const payment = await service.initiate("gateway", {
      paymentId: "pay-3",
      orderId: "order-3",
      amountMinor: 1000,
      currency: "PHP",
      idempotencyKey: "checkout-3",
    });
    const result = await service.refund(payment, 400);
    assert.equal(refunded, 400);
    assert.equal(result.state, "refunded");
    assert.equal(result.amountMinor, 400);
});

test("switches a failed gateway attempt to a fresh COD attempt", async () => {
    let cancelled = 0;
    const service = createPaymentService([
      createGatewayPaymentAdapter({
        createPayment: async () => ({ providerReference: "gateway-switch" }),
        cancelPayment: async () => { cancelled += 1; },
      }),
      createCodPaymentAdapter(),
    ]);
    const gateway = await service.initiate("gateway", {
      paymentId: "pay-switch-gateway",
      orderId: "order-switch",
      amountMinor: 1000,
      currency: "PHP",
      idempotencyKey: "gateway-key",
    });
    const cod = await service.switchMethod({ ...gateway, state: "authorizing" }, "cod", {
      paymentId: "pay-switch-cod",
      orderId: "order-switch",
      amountMinor: 1000,
      currency: "PHP",
      idempotencyKey: "cod-key",
    });
    assert.equal(cancelled, 1);
    assert.equal(cod.method, "cod");
    assert.equal(cod.state, "cod_pending");
});

test("applies COD risk and transition rules", () => {
    assert.deepEqual(assessCodEligibility({ amountMinor: 100, failedDeliveryCount: 0, serviceable: true }), { eligible: true });
    assert.deepEqual(assessCodEligibility({ amountMinor: 100, failedDeliveryCount: 0, serviceable: false }), { eligible: false, reason: "unserviceable" });
    assert.throws(() => assertPaymentStateTransition("cod_pending", "captured"));
});

test("uses separate ledger postings for COD collection and gateway capture", () => {
  assert.deepEqual(ledgerPostingForPayment("cod", "collect"), {
    debit: "courier_cash",
    credit: "customer_receivable",
  });
  assert.deepEqual(ledgerPostingForPayment("cod", "settle"), {
    debit: "merchant_cash",
    credit: "courier_cash",
  });
  assert.deepEqual(ledgerPostingForPayment("gateway", "capture"), {
    debit: "gateway_clearing",
    credit: "customer_receivable",
  });
});
