import assert from "node:assert/strict";
import test from "node:test";
import {
  cancelSimulatedOrder,
  createSimulatedOrder,
  handleSimulatedCustomerOrderDetailRequest,
  handleSimulatedCustomerOrdersRequest,
  handleSimulatedOrderCancelRequest,
  persistSimulatedOrderCancellation,
  isLocalSimulatedCommerce,
  resetSimulatedCommerce,
} from "./stress-commerce.ts";

const env = {
  UVS_E2E_LOCAL: "1",
  UVS_STRESS_PROFILE: "local-simulated",
  JWT_SECRET: "secret",
};

async function workerToken(secret: string, claims: Record<string, unknown>): Promise<string> {
  const encode = (value: string): string => Buffer.from(value).toString("base64url");
  const header = encode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encode(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60, ...claims }));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${Buffer.from(signature).toString("base64url")}`;
}

test.beforeEach(() => resetSimulatedCommerce());

test("simulated commerce is enabled only for the explicit local profile", () => {
  assert.equal(isLocalSimulatedCommerce(env), true);
  assert.equal(isLocalSimulatedCommerce({ ...env, UVS_E2E_LOCAL: "0" }), false);
  assert.equal(isLocalSimulatedCommerce({ ...env, UVS_STRESS_PROFILE: "sandbox-mutation" }), false);
});

test("idempotency replays the same simulated order and rejects a changed payload", () => {
  const input = {
    idempotencyKey: "stress-run-1",
    requestHash: "hash-a",
    email: "qa@example.com",
    fullName: "QA Tester",
    phone: "+639171234567",
    customerEmailHash: "a".repeat(64),
    storeId: "shop-1",
    shippingAddress: { address: "123 Test Street" },
    items: [{ id: "variant-1", title: "Test Guitar", quantity: 1, unit_price: 2991, thumbnail: null }],
    total: 2991,
  };
  const first = createSimulatedOrder(input);
  const replay = createSimulatedOrder(input);
  const conflict = createSimulatedOrder({ ...input, requestHash: "hash-b" });
  assert.ok(first.order);
  assert.equal(replay.order?.id, first.order?.id);
  assert.equal(replay.conflict, false);
  assert.equal(conflict.order, null);
  assert.equal(conflict.conflict, true);
});

test("cancellation is bounded and replay-safe", async () => {
  const result = createSimulatedOrder({
    idempotencyKey: "stress-run-2",
    requestHash: "hash",
    email: "qa@example.com",
    fullName: "QA Tester",
    phone: "+639171234567",
    customerEmailHash: "b".repeat(64),
    storeId: "shop-1",
    shippingAddress: {},
    items: [],
    total: 0,
  });
  assert.ok(result.order);
  const first = cancelSimulatedOrder(result.order.capabilityId);
  const second = cancelSimulatedOrder(result.order.capabilityId);
  assert.equal(first?.status, "cancelled");
  assert.equal(second?.status, "cancelled");
  const response = handleSimulatedOrderCancelRequest(new Request("http://127.0.0.1/store/stress/orders/x/cancel", { method: "POST" }), "missing", env);
  assert.equal(response.status, 404);
});

test("local simulated orders appear in authenticated purchase history", async () => {
  const created = createSimulatedOrder({
    idempotencyKey: "history-run-1",
    requestHash: "hash",
    email: "buyer@example.com",
    fullName: "QA Tester",
    phone: "+639171234567",
    customerEmailHash: "c".repeat(64),
    storeId: "shop-1",
    shippingAddress: { city: "Manila" },
    items: [{ id: "variant-1", title: "Test Guitar", quantity: 1, unit_price: 2991, thumbnail: null }],
    total: 2991,
  });
  assert.ok(created.order);
  const token = await workerToken("secret", { sub: "auth-user-1", email: "buyer@example.com" });
  const request = new Request("https://worker.test/store/customers/me/orders", { headers: { Authorization: `Bearer ${token}` } });
  const list = await handleSimulatedCustomerOrdersRequest(request, env);
  assert.equal(list.status, 200);
  const listBody = (await list.json()) as { orders: Array<{ id: string; display_id: string; total: number }> };
  assert.equal(listBody.orders[0]?.id, created.order.capabilityId);
  assert.equal(listBody.orders[0]?.display_id, created.order.id);
  assert.equal(listBody.orders[0]?.total, 299100);

  const detail = await handleSimulatedCustomerOrderDetailRequest(
    new Request(`https://worker.test/store/customers/me/orders/${created.order.id}`, { headers: { Authorization: `Bearer ${token}` } }),
    env,
    created.order.id,
  );
  assert.equal(detail.status, 200);
  const detailBody = (await detail.json()) as { order: { items: Array<{ title: string }> } };
  assert.equal(detailBody.order.items[0]?.title, "Test Guitar");
});

test("simulated cancellation closes the persisted gateway attempt", async () => {
  const statements: string[] = [];
  await persistSimulatedOrderCancellation(
    {
      async query<T extends Record<string, unknown>>(sql: string) {
        statements.push(sql);
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      },
    },
    "uvs-preview",
    "stress_order_1",
  );
  assert.match(statements[0], /SET status='cancelled'/);
  assert.match(statements[0], /payment_method='gateway'/);
  assert.match(statements[0], /collection_state NOT IN/);
});

test("local simulated identity marker is scoped to the local profile", async () => {
  const created = createSimulatedOrder({
    idempotencyKey: "local-e2e-history",
    requestHash: "hash",
    email: "e2e-test@example.com",
    fullName: "Local QA",
    phone: "+639171234567",
    customerEmailHash: "d".repeat(64),
    storeId: "shop-1",
    shippingAddress: {},
    items: [],
    total: 0,
  });
  assert.ok(created.order);
  const local = await handleSimulatedCustomerOrdersRequest(
    new Request("https://worker.test/store/customers/me/orders", {
      headers: { Authorization: "Bearer local-e2e" },
    }),
    env,
  );
  assert.equal(local.status, 200);
  assert.equal(((await local.json()) as { orders: unknown[] }).orders.length, 1);

  const productionLike = await handleSimulatedCustomerOrdersRequest(
    new Request("https://worker.test/store/customers/me/orders", {
      headers: { Authorization: "Bearer local-e2e" },
    }),
    { ...env, UVS_E2E_LOCAL: "0" },
  );
  assert.equal(productionLike.status, 404);
});

test("does not reconcile a local synthetic HitPay order through the provider", async () => {
  const created = createSimulatedOrder({
    idempotencyKey: "local-hitpay-reconcile",
    requestHash: "hash",
    email: "buyer@example.com",
    fullName: "QA Tester",
    phone: "+639171234567",
    customerEmailHash: "e".repeat(64),
    storeId: "shop-1",
    shippingAddress: { address: "123 Test Street" },
    items: [],
    total: 2991,
    paymentMethod: "gateway",
  });
  assert.ok(created.order);
  created.order.paymentRequestId = "request-1";
  const token = await workerToken("secret", { sub: "auth-user-1", email: "buyer@example.com" });
  let providerCalls = 0;
  const response = await handleSimulatedCustomerOrderDetailRequest(
    new Request(`https://worker.test/store/customers/me/orders/${created.order.id}`, { headers: { Authorization: `Bearer ${token}` } }),
    {
      ...env,
      HITPAY_API_KEY: "sandbox-key",
      HITPAY_API_BASE_URL: "https://api.sandbox.hit-pay.com",
      fetch: async () => {
        providerCalls += 1;
        return new Response(JSON.stringify({ id: "request-1", status: "completed", amount: "2991.00", currency: "PHP", reference_number: created.order?.id }), { status: 200 });
      },
    },
    created.order.id,
  );
  const body = (await response.json()) as { order: { status: string; payment_status: string; metadata: Record<string, unknown> } };
  assert.equal(body.order.status, "pending_payment");
  assert.equal(body.order.payment_status, "pending");
  assert.equal(body.order.metadata.payment_provider, "hitpay");
  assert.equal(body.order.metadata.gateway_payment_status, "pending");
  assert.equal(providerCalls, 0);
});
