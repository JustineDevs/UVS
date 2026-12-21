import assert from "node:assert/strict";
import test from "node:test";
import { getVariantAvailability } from "./inventory.ts";
import { handlePancakeStorefrontCatalogRequest } from "./pancake-catalog.ts";
import { handlePancakeOrderCreateRequest } from "./pancake-order.ts";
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

test("hard stress: Storefront checkout/payment path stays provider-free under concurrency", async () => {
  let providerCalls = 0;
  let logisticsWrites = 0;
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (/\b(?:INSERT|UPDATE|DELETE)\b[\s\S]*delivery_logistics/i.test(sql)) logisticsWrites += 1;
      if (sql.includes("pancake_catalog_variation_projection")) {
        return {
          rows: [{
            shop_id: "dev-shop",
            pancake_product_id: "product-1",
            pancake_variation_id: "variation-1",
            name: "Stress item",
            price_major: "100",
            remain_quantity: 10_000,
            availability: "available",
          }] as unknown as T[],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  const env = {
    DEFAULT_ORGANIZATION_ID: "uvs-preview",
    UVS_E2E_LOCAL: "1",
    UVS_STRESS_PROFILE: "local-simulated",
    PANCAKE_ORDER_CREATION_ENABLED: "false",
    STOREFRONT_PUBLIC_URL: "http://127.0.0.1:3000",
    fetch: async () => {
      providerCalls += 1;
      throw new Error("external_provider_must_not_be_called");
    },
  };
  const responses = await Promise.all(Array.from({ length: 1_000 }, (_, index) => handlePancakeOrderCreateRequest(
    new Request("http://127.0.0.1:8787/store/pancake/orders", {
      method: "POST",
      headers: { "Idempotency-Key": `UVS-TEST-HARD-${index}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentMethod: "gateway",
        gatewayMethod: "card",
        lines: [{ variantId: "variation-1", quantity: 1 }],
        fullName: "Local Stress",
        phone: "+639171234567",
        email: `stress-${index}@example.com`,
        shippingAddress: {
          address: "1 Main Street",
          fullName: "Local Stress",
          phoneNumber: "+639171234567",
          province: "Metro Manila",
          district: "Manila",
          commune: "Ermita",
          postCode: "1000",
          countryCode: "PH",
        },
      }),
    }),
    database,
    env,
  )));
  const payloads = await Promise.all(responses.map((response) => response.json() as Promise<{ orderId?: string; checkoutUrl?: string | null }>));
  assert.ok(responses.every((response) => response.status === 201));
  assert.equal(new Set(payloads.map((payload) => payload.orderId)).size, 1_000);
  assert.ok(payloads.every((payload) => /^stress_/.test(payload.orderId ?? "")));
  assert.ok(payloads.every((payload) => /localPayment=1/u.test(payload.checkoutUrl ?? "")));
  assert.equal(providerCalls, 0);
  assert.equal(logisticsWrites, 0);
});

test("hard stress: concurrent simulated payment reconciliation stays provider-free", async () => {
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
  const payloads = await Promise.all(responses.map((response) => response.json() as Promise<{ order: { status: string; payment_status: string; fulfillment_status: string; fulfillments: unknown[] } }>));
  assert.ok(payloads.every((payload) => payload.order.status === "pending_payment" && payload.order.payment_status === "pending"));
  assert.ok(payloads.every((payload) => payload.order.fulfillment_status === "pending" && payload.order.fulfillments.length === 0));
  assert.equal(fetchCalls, 0);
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

test("hard stress: Storefront inventory projection stays identical across concurrent catalog reads", async () => {
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("FROM public.pancake_catalog_shop_bindings")) {
        return { rows: [{ shop_id: "dev-shop", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
      }
      if (sql.includes("COUNT(DISTINCT")) {
        return { rows: [{ count: "1" }] as unknown as T[], rowCount: 1 };
      }
      return {
        rows: [{
          pancake_product_id: "product-1",
          pancake_variation_id: "variation-1",
          name: "Stress instrument",
          sku: "STRESS-1",
          price_major: "100",
          price_minor_unit_scale: 0,
          currency_code: "PHP",
          remain_quantity: 7,
          availability: "available",
          variation_metadata: {},
          images: [{ url: "https://cdn.test/stress.jpg" }],
          product_metadata: {},
        }] as unknown as T[],
        rowCount: 1,
      };
    },
  };
  const responses = await Promise.all(Array.from({ length: 1_000 }, () => handlePancakeStorefrontCatalogRequest(
    new Request("https://store.test/store/pancake/catalog"),
    database,
    { DEFAULT_ORGANIZATION_ID: "dev-org" },
  )));
  const payloads = await Promise.all(responses.map((response) => response.json() as Promise<{ products: Array<{ variants: Array<{ inventory_quantity: number; available: boolean }> }> }>));
  assert.ok(responses.every((response) => response.status === 200));
  assert.ok(payloads.every((payload) => payload.products[0]?.variants[0]?.inventory_quantity === 7));
  assert.ok(payloads.every((payload) => payload.products[0]?.variants[0]?.available === true));
});

test("hard stress: POS/payment/logistics lifecycle invariants hold across 1,000 local orders", () => {
  const lifecycle = [0, 1, 8, 9, 2, 3] as const;
  const rank = { pending: 0, ready_to_ship: 1, shipped: 2, delivered: 3 } as const;

  for (let order = 0; order < 1_000; order += 1) {
    let previousRank = -1;
    for (const status of lifecycle) {
      const cod = mapPancakeOrderStatus(status, "cod");
      const gateway = mapPancakeOrderStatus(status, "gateway");
      assert.ok(cod.fulfillmentStatus in rank);
      assert.ok(rank[cod.fulfillmentStatus as keyof typeof rank] >= previousRank);
      previousRank = rank[cod.fulfillmentStatus as keyof typeof rank];
      if (cod.fulfillmentStatus !== "delivered") assert.notEqual(cod.paymentStatus, "paid");
      assert.equal(gateway.paymentStatus, status === 3 ? "paid" : status === 0 ? "pending" : "paid");
    }

    for (const cancelledStatus of [4, 5, 6, 7, 15]) {
      const cancelled = mapPancakeOrderStatus(cancelledStatus, "cod");
      assert.deepEqual(cancelled, { storefrontStatus: "cancelled", paymentStatus: "failed", fulfillmentStatus: "cancelled" });
    }
  }
});
