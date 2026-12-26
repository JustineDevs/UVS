import assert from "node:assert/strict";
import test from "node:test";
import { createGatewayCheckout } from "./pancake-payment-attempts.ts";

test("reuses a persisted HitPay checkout for an idempotent retry", async () => {
  const queries: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      queries.push(sql);
      return {
        rows: [
          {
            provider_payment_id: "hitpay-payment-1",
            provider_payload: { checkout_url: "https://sandbox.hit-pay.test/checkout/1" },
          },
        ] as unknown as T[],
        rowCount: 1,
      };
    },
  };

  const payment = await createGatewayCheckout(
    { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production" },
    database,
    {
      organizationId: "org-test",
      orderId: "order-test",
      correlationId: "00000000-0000-4000-8000-000000000001",
      idempotencyKey: "checkout-test",
      amountMinor: 299100,
      currency: "PHP",
      email: "customer@example.com",
      name: "Customer Test",
      phone: "09171234567",
      shippingAddress: {
        address: "1 Main Street",
        fullName: "Customer Test",
        phoneNumber: "09171234567",
        province: "Metro Manila",
        district: "Manila",
        commune: "Ermita",
        postCode: "1000",
        countryCode: "PH",
      },
      paymentMethod: "qrph_netbank",
    },
  );

  assert.deepEqual(payment, {
    id: "hitpay-payment-1",
    url: "https://sandbox.hit-pay.test/checkout/1",
    amount: "2991",
    currency: "PHP",
    reference_number: "order-test",
    status: "pending",
  });
  assert.equal(queries.length, 1);
  assert.match(queries[0], /payment_attempts/);
});
