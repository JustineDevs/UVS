import assert from "node:assert/strict";
import test from "node:test";
import { createHitPayPaymentRequest, createHitPayWebhookAdapter, getHitPayPaymentRequest } from "./hitpay.ts";

test("creates a HitPay hosted payment request with server-only authentication", async () => {
  let captured: Request | null = null;
  const result = await createHitPayPaymentRequest(
    {
      APP_ENV: "production",
      DEFAULT_ORGANIZATION_ID: "uvs-production",
      PANCAKE_SHOP_ID: "430189493",
      HITPAY_API_KEY: "sandbox-key",
      STOREFRONT_PUBLIC_URL: "https://store.example.test",
      HITPAY_API_BASE_URL: "https://api.hit-pay.com",
      fetch: async (input, init) => {
        captured = new Request(input, init);
        return new Response(JSON.stringify({
          id: "request-1",
          url: "https://securecheckout.sandbox.hit-pay.com/payment-request/request-1/checkout",
          amount: "2991.00",
          currency: "PHP",
          reference_number: "order-1",
          status: "pending",
        }), { status: 201 });
      },
    },
    { amountMinor: 299100, currency: "PHP", referenceNumber: "order-1", email: "buyer@example.test", name: "Buyer", phone: "+639171234567", address: { line1: "123 Test Street", city: "General Trias", state: "Cavite", country: "PH", postal_code: "4107" }, purpose: "Order order-1", orderId: "order-1" },
  );
  assert.equal(result.id, "request-1");
  assert.equal(result.url.includes("securecheckout"), true);
  assert.equal(captured?.headers.get("X-BUSINESS-API-KEY"), "sandbox-key");
  assert.equal(captured?.headers.get("Content-Type"), "application/x-www-form-urlencoded");
  assert.equal(await captured?.text(), "amount=2991.00&currency=PHP&email=buyer%40example.test&name=Buyer&phone=%2B639171234567&address%5Bline1%5D=123+Test+Street&address%5Bline2%5D=&address%5Bcity%5D=General+Trias&address%5Bstate%5D=Cavite&address%5Bcountry%5D=PH&address%5Bpostal_code%5D=4107&purpose=Order+order-1&reference_number=order-1&redirect_url=https%3A%2F%2Fstore.example.test%2Faccount%2Forders%2Forder-1%3Fpayment%3Dhitpay&payment_methods%5B%5D=card_cybersource");
});

test("restricts the hosted checkout to the selected QR Ph method", async () => {
  let captured: Request | null = null;
  await createHitPayPaymentRequest(
    {
      APP_ENV: "production",
      DEFAULT_ORGANIZATION_ID: "uvs-production",
      PANCAKE_SHOP_ID: "430189493",
      HITPAY_API_KEY: "sandbox-key",
      STOREFRONT_PUBLIC_URL: "https://store.example.test",
      fetch: async (input, init) => {
        captured = new Request(input, init);
        return new Response(JSON.stringify({ id: "request-qr", url: "https://checkout.sandbox.hit-pay.com/request-qr" }), { status: 201 });
      },
    },
    { amountMinor: 10000, currency: "PHP", referenceNumber: "order-qr", email: "buyer@example.test", name: "Buyer", phone: "+639171234567", address: { line1: "123 Test Street", city: "Manila", state: "Metro Manila", country: "PH", postal_code: "1000" }, purpose: "Order order-qr", orderId: "order-qr", paymentMethods: ["qrph_netbank"] },
  );
  assert.equal((await captured?.text()).endsWith("payment_methods%5B%5D=qrph_netbank"), true);
});

test("reads payment status with server-only authentication", async () => {
  let captured: Request | null = null;
  const result = await getHitPayPaymentRequest(
    {
      APP_ENV: "production",
      DEFAULT_ORGANIZATION_ID: "uvs-production",
      PANCAKE_SHOP_ID: "430189493",
      HITPAY_API_KEY: "sandbox-key",
      HITPAY_API_BASE_URL: "https://api.hit-pay.com",
      fetch: async (input, init) => {
        captured = new Request(input, init);
        return new Response(JSON.stringify({ id: "request-1", status: "completed", amount: "2991.00", currency: "PHP", reference_number: "order-1" }), { status: 200 });
      },
    },
    "request-1",
  );
  assert.equal(result.status, "completed");
  assert.equal(captured?.method, "GET");
  assert.equal(captured?.url, "https://api.hit-pay.com/v1/payment-requests/request-1");
  assert.equal(captured?.headers.get("X-BUSINESS-API-KEY"), "sandbox-key");
});

test("blocks direct HitPay status reads from local runtimes before transport", async () => {
  let calls = 0;
  await assert.rejects(
    getHitPayPaymentRequest(
      {
        APP_ENV: "dev",
        DEFAULT_ORGANIZATION_ID: "uvs-preview",
        PANCAKE_SHOP_ID: "1943092442",
        HITPAY_API_KEY: "stale-local-key",
        fetch: async () => {
          calls += 1;
          return new Response("{}", { status: 200 });
        },
      },
      "synthetic-request",
    ),
    /external_mutation_blocked:hitpay:/,
  );
  assert.equal(calls, 0);
});

test("maps HitPay completed webhook payloads to the unified gateway event", () => {
  const adapter = createHitPayWebhookAdapter({ HITPAY_SALT: "salt" });
  const event = adapter.parse(JSON.stringify({
    id: "request-1",
    status: "completed",
    amount: "2991.00",
    currency: "PHP",
    reference_number: "order-1",
    updated_at: "2026-12-14T10:00:00Z",
    payments: [{ id: "payment-1", amount: "2991.00", currency: "PHP", fees: "75.00", payment_type: "gcash" }],
  }));
  assert.deepEqual(event, {
    eventId: "request-1:completed:2026-12-14T10:00:00Z:payment-1",
    type: "captured",
    paymentReference: "order-1",
    amountMinor: 299100,
    currency: "PHP",
    occurredAt: "2026-12-14T10:00:00Z",
    metadata: {
      hitpay_payment_request_id: "request-1",
      hitpay_payment_id: "payment-1",
      hitpay_fee: "75.00",
      hitpay_payment_type: "gcash",
    },
  });
});

test("accepts documented succeeded status and numeric major-unit amounts", () => {
  const adapter = createHitPayWebhookAdapter({ HITPAY_SALT: "salt" });
  const event = adapter.parse(JSON.stringify({
    id: "request-2",
    status: "succeeded",
    amount: 100,
    currency: "PHP",
    reference_number: "order-2",
  }));
  assert.equal(event?.type, "captured");
  assert.equal(event?.amountMinor, 10000);
});

test("maps cancelled and refunded payment-request states", () => {
  const adapter = createHitPayWebhookAdapter({ HITPAY_SALT: "salt" });
  assert.equal(adapter.parse(JSON.stringify({ id: "request-3", status: "cancelled", reference_number: "order-3" }))?.type, "cancelled");
  assert.equal(adapter.parse(JSON.stringify({ id: "request-4", status: "refunded", reference_number: "order-4" }))?.type, "refunded");
});

test("keeps different HitPay payment-request states distinct for deduplication", () => {
  const adapter = createHitPayWebhookAdapter({ HITPAY_SALT: "salt" });
  const failed = adapter.parse(JSON.stringify({
    id: "request-5",
    status: "failed",
    reference_number: "order-5",
    updated_at: "2026-12-14T10:00:00Z",
  }));
  const completed = adapter.parse(JSON.stringify({
    id: "request-5",
    status: "completed",
    reference_number: "order-5",
    updated_at: "2026-12-14T10:05:00Z",
    payments: [{ id: "payment-5", amount: "100.00", currency: "PHP" }],
  }));
  assert.notEqual(failed?.eventId, completed?.eventId);
});

test("verifies HitPay webhook signatures against the raw request body", async () => {
  const rawBody = JSON.stringify({ id: "request-1", status: "completed", reference_number: "order-1" });
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode("salt"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const adapter = createHitPayWebhookAdapter({ HITPAY_SALT: "salt" });
  assert.equal(await adapter.verify(new Request("https://worker.test/webhooks/hitpay", { headers: { "Hitpay-Signature": signature, "Hitpay-Event-Object": "payment_request" } }), rawBody), true);
  const invalidSignature = `${signature[0] === "0" ? "1" : "0"}${signature.slice(1)}`;
  assert.equal(await adapter.verify(new Request("https://worker.test/webhooks/hitpay", { headers: { "Hitpay-Signature": invalidSignature } }), rawBody), false);
  assert.equal(await adapter.verify(new Request("https://worker.test/webhooks/hitpay", { headers: { "Hitpay-Signature": signature, "Hitpay-Event-Object": "charge" } }), rawBody), false);
});
