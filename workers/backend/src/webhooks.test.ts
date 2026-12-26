import assert from "node:assert/strict";
import test from "node:test";
import { handleWorkerWebhookRequest, verifyExactWebhookToken } from "./webhooks.ts";

test("accepts only the configured Webcake webhook token", () => {
  assert.equal(verifyExactWebhookToken("secret", "secret"), true);
  assert.equal(verifyExactWebhookToken("secret", "other"), false);
  assert.equal(verifyExactWebhookToken(null, "secret"), false);
});

test("persists and deduplicates Pancake webhook events", async () => {
  const queries: unknown[][] = [];
  const database = {
    query: async (_sql: string, values?: unknown[]) => {
      queries.push(values ?? []);
      return { rows: queries.length === 1 ? [{ inserted: true }] : [], rowCount: queries.length === 1 ? 1 : 0 };
    },
  } as never;
  const request = () => new Request("https://worker.test/webhooks/pancake", {
    method: "POST",
    headers: { "x-webhook-token": "webcake-secret", "content-type": "application/json" },
    body: JSON.stringify({ id: "event-1", type: "product.updated", product_id: "product-1" }),
  });
  const first = await handleWorkerWebhookRequest(request(), database, "pancake", { PANCAKE_POS_API_KEY: "webcake-secret" });
  const duplicate = await handleWorkerWebhookRequest(request(), database, "pancake", { PANCAKE_POS_API_KEY: "webcake-secret" });
  assert.equal(first.status, 202);
  assert.equal(duplicate.status, 202);
  assert.equal((await first.json()).duplicate, false);
  assert.equal((await duplicate.json()).duplicate, true);
  assert.equal(queries.length, 2);
});

test("projects Pancake COD status changes without marking payment paid early", async () => {
  const statements: string[] = [];
  const database = {
    query: async (sql: string) => {
      statements.push(sql);
      return { rows: statements.length === 1 ? [{ inserted: true }] : [], rowCount: statements.length === 1 ? 1 : 0 };
    },
  } as never;
  const response = await handleWorkerWebhookRequest(
    new Request("https://worker.test/webhooks/pancake", {
      method: "POST",
      headers: { "x-webhook-token": "webcake-secret", "content-type": "application/json" },
      body: JSON.stringify({ id: "event-2", type: "order.updated", data: { order: { id: "430189493-1", shop_id: "430189493", status: 8 } } }),
    }),
    database,
    "pancake",
    { PANCAKE_POS_API_KEY: "webcake-secret", DEFAULT_ORGANIZATION_ID: "org-1" },
  );
  assert.equal(response.status, 202);
  assert.equal(statements.length, 2);
  assert.match(statements[1], /UPDATE public\.pancake_order_read_projection/);
  assert.match(statements[1], /\$9::timestamptz IS NOT NULL/);
  assert.doesNotMatch(statements[1], /\$9::timestamptz IS NULL/);
});
