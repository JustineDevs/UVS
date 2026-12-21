import assert from "node:assert/strict";
import test from "node:test";
import { getVariantAvailability } from "./inventory.ts";
import { mapPancakeOrderStatus } from "./pancake-order-projection.ts";
import {
  createSimulatedOrder,
  handleSimulatedCustomerOrderDetailRequest,
  resetSimulatedCommerce,
} from "./stress-commerce.ts";

test.beforeEach(() => resetSimulatedCommerce());

test("hard stress: concurrent retries create one simulated order per idempotency key", async () => {
  const input = {
    idempotencyKey: "UVS-TEST-CONCURRENT-001",
    requestHash: "same-request-hash",
    email: "e2e-test@example.com",
    fullName: "Local Stress",
    phone: "+639171234567",
    customerEmailHash: "a".repeat(64),
    storeId: "dev-shop",
    shippingAddress: { province: "Metro Manila" },
    items: [{ id: "variation-1", title: "Test item", quantity: 1, unit_price: 100, thumbnail: null }],
    total: 100,
    paymentMethod: "gateway" as const,
  };
  const attempts = await Promise.all(Array.from({ length: 1_000 }, () => Promise.resolve(createSimulatedOrder(input))));
  const successful = attempts.flatMap((attempt) => attempt.order ? [attempt.order.id] : []);
  assert.equal(successful.length, 1_000);
  assert.equal(new Set(successful).size, 1);
  assert.equal(attempts.filter((attempt) => attempt.conflict).length, 0);
});

test("hard stress: concurrent simulated payment reconciliation is stable and provider-free", async () => {
  const created = createSimulatedOrder({
    idempotencyKey: "UVS-TEST-PAYMENT-001",
    requestHash: "payment-hash",
    email: "e2e-test@example.com",
    fullName: "Local Stress",
    phone: "+639171234567",
    customerEmailHash: "b".repeat(64),
    storeId: "dev-shop",
    shippingAddress: { province: "Metro Manila" },
    items: [{ id: "variation-1", title: "Test item", quantity: 1, unit_price: 100, thumbnail: null }],
    total: 100,
    paymentMethod: "gateway",
  });
  assert.ok(created.order);
  created.order.paymentRequestId = "local-payment-001";
  let fetchCalls = 0;
  const env = {
    UVS_E2E_LOCAL: "1",
    UVS_STRESS_PROFILE: "local-simulated",
    JWT_SECRET: "not-used-for-local-e2e",
    HITPAY_API_KEY: "sandbox-placeholder",
    HITPAY_API_BASE_URL: "https://sandbox.invalid",
    fetch: async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({ id: "local-payment-001", status: "completed", amount: "100.00", currency: "PHP", reference_number: created.order?.id }), { status: 200 });
    },
  };
  const responses = await Promise.all(Array.from({ length: 500 }, () => handleSimulatedCustomerOrderDetailRequest(
    new Request("https://worker.test/store/customers/me/orders/order", { headers: { Authorization: "Bearer local-e2e" } }),
    env,
    created.order!.id,
  )));
  assert.ok(responses.every((response) => response.status === 200));
  const payloads = await Promise.all(responses.map((response) => response.json() as Promise<{ order: { status: string; payment_status: string } }>));
  assert.ok(payloads.every((payload) => payload.order.status === "paid" && payload.order.payment_status === "completed"));
  assert.equal(fetchCalls, 500);
});

test("hard stress: inventory reads remain tenant/shop scoped and non-negative under concurrency", async () => {
  const queries: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      queries.push(sql);
      return { rows: [{ variant_id: "variation-1", manage_inventory: true, stocked_quantity: 10, reserved_quantity: 14, incoming_quantity: 3, available: true, availability: "available" }] as unknown as T[], rowCount: 1 };
    },
  };
  const results = await Promise.all(Array.from({ length: 1_000 }, () => getVariantAvailability("variation-1", database, { organizationId: "dev-org", shopId: "dev-shop" })));
  assert.ok(results.every((result) => result?.availableQuantity === 0));
  assert.equal(results.length, 1_000);
  assert.ok(queries.every((sql) => sql.includes("organization_id = $2") && sql.includes("shop_id = $3")));
});

test("hard stress: POS status mapping never marks COD paid before delivery", () => {
  for (const status of [0, 1, 2, 8, 9, 3, 16, 4, 5, 6, 7, 15, 20]) {
    const state = mapPancakeOrderStatus(status, "cod");
    if (state.fulfillmentStatus !== "delivered") assert.notEqual(state.paymentStatus, "paid");
  }
});
