import assert from "node:assert/strict";
import test from "node:test";
import { handleCustomerOrderDetailRequest, handleCustomerOrdersRequest, handleCustomerReceiptRequest } from "./orders.ts";

async function token(): Promise<string> {
  const encode = (value: string): string => Buffer.from(value).toString("base64url");
  const header = encode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encode(JSON.stringify({ sub: "customer_1", email: "buyer@example.com" }));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("secret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${Buffer.from(signature).toString("base64url")}`;
}

function database() {
  return {
    async query<T extends Record<string, unknown>>(sql: string): Promise<{ rows: T[]; rowCount: number }> {
      if (sql.includes("pancake_order_read_projection") && sql.trimStart().startsWith("SELECT")) {
        return {
          rows: [{
            id: "projection-row",
            external_order_id: "430189493-1001",
            customer_email: "buyer@example.com",
            customer_name: "Buyer",
            customer_phone: "+639171234567",
            payment_method: "cod",
            payment_status: "pending",
            storefront_status: "pending_payment",
            fulfillment_status: "pending",
            currency_code: "PHP",
            subtotal_minor: "299100",
            shipping_minor: "0",
            discount_minor: "0",
            tax_minor: "0",
            total_minor: "299100",
            items: [{ id: "v-1", title: "V-Black EA", quantity: 1, unit_price: 299100 }],
            shipping_address: { fullName: "Buyer", address: "Main street", countryCode: "PH" },
            metadata: {},
            source_created_at: "2026-12-11T00:00:00.000Z",
            source_updated_at: null,
            created_at: "2026-12-11T00:00:00.000Z",
            updated_at: "2026-12-11T00:00:00.000Z",
          }] as unknown as T[],
          rowCount: 1,
        };
      }
      throw new Error("legacy_native_query_should_not_run");
    },
    async end() {},
  };
}

test("account order history reads Pancake projections before retired native tables", async () => {
  const response = await handleCustomerOrdersRequest(
    new Request("https://api.example/store/customers/me/orders", { headers: { Authorization: `Bearer ${await token()}` } }),
    database(),
    { JWT_SECRET: "secret", DEFAULT_ORGANIZATION_ID: "org-1" },
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).orders[0].id, "430189493-1001");
});

test("account order detail resolves an external Pancake ID without an order_ prefix", async () => {
  const response = await handleCustomerOrderDetailRequest(
    new Request("https://api.example/store/customers/me/orders/430189493-1001", { headers: { Authorization: `Bearer ${await token()}` } }),
    database(),
    { JWT_SECRET: "secret", DEFAULT_ORGANIZATION_ID: "org-1" },
    "430189493-1001",
  );
  assert.equal(response.status, 200);
  const body = await response.json() as { order?: Record<string, unknown> };
  assert.equal(body.order?.id, "430189493-1001");
  assert.equal(body.order?.payment_status, "pending");
});

test("account receipt rejects anonymous access before querying receipt data", async () => {
  const response = await handleCustomerReceiptRequest(
    new Request("https://api.example/store/customers/me/orders/order_1/receipt"),
    {
      async query() {
        throw new Error("anonymous_receipt_must_not_query");
      },
      async end() {},
    },
    { JWT_SECRET: "secret" },
    "order_1",
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "unauthorized" });
});
