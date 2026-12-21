import assert from "node:assert/strict";
import test from "node:test";
import { handleGatewayWebhookRequest, type GatewayWebhookAdapter } from "./gateway-webhooks.ts";
import type { WorkerDatabaseClient } from "./database.ts";

function database(responder: (sql: string, values: readonly unknown[]) => Record<string, unknown>[] = () => []): WorkerDatabaseClient {
  return {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      const rows = responder(sql, values) as T[];
      return { rows, rowCount: rows.length };
    },
    async end() {},
  };
}

const adapter: GatewayWebhookAdapter = {
  provider: "gateway-test",
  async verify(_request, rawBody) { return rawBody.includes("signed"); },
  parse(rawBody) {
    const body = JSON.parse(rawBody) as Record<string, unknown>;
    return {
      eventId: String(body.id),
      type: body.type as "captured",
      paymentReference: String(body.paymentReference),
      amountMinor: 299100,
      currency: "PHP",
      occurredAt: null,
    };
  },
};

test("gateway webhook verifies, deduplicates, and applies the normalized event", async () => {
  const statements: string[] = [];
  const app = database((sql) => {
    statements.push(sql);
    if (sql.startsWith("INSERT INTO public.payment_webhook_events")) return [{ inserted: true }];
    if (sql.startsWith("SELECT public.record_gateway_payment_event")) return [{ result: { handled: true, payment_attempt_id: "00000000-0000-4000-8000-000000000001", state: "captured" } }];
    return [];
  });
  const response = await handleGatewayWebhookRequest(
    new Request("https://worker.test/webhooks/gateway", { method: "POST", body: JSON.stringify({ id: "event-1", type: "captured", paymentReference: "pay-1", signed: true }) }),
    app,
    "org-1",
    adapter,
  );
  assert.equal(response.status, 202);
  assert.equal((await response.json()).duplicate, false);
  assert.match(statements[0], /ON CONFLICT \(provider,event_id\) DO NOTHING/);
  assert.match(statements[1], /record_gateway_payment_event/);
  assert.match(statements[2], /processed_at=now\(\)/);
});

test("gateway webhook rejects an invalid signature before database access", async () => {
  let queries = 0;
  const app = database(() => { queries += 1; return []; });
  const response = await handleGatewayWebhookRequest(
    new Request("https://worker.test/webhooks/gateway", { method: "POST", body: JSON.stringify({ id: "event-1" }) }),
    app,
    "org-1",
    adapter,
  );
  assert.equal(response.status, 401);
  assert.equal(queries, 0);
});

test("gateway webhook retries a previously failed event", async () => {
  let insertCalls = 0;
  let transitionCalls = 0;
  let payloadHash = "";
  const app = database((sql, values) => {
    if (sql.startsWith("INSERT INTO public.payment_webhook_events")) {
      insertCalls += 1;
      if (insertCalls === 1) payloadHash = String(values[4]);
      return insertCalls === 1 ? [{ inserted: true }] : [];
    }
    if (sql.startsWith("SELECT payload_hash")) return [{ payload_hash: payloadHash }];
    if (sql.startsWith("UPDATE public.payment_webhook_events") && sql.includes("processed_at=now()")) {
      return [];
    }
    if (sql.startsWith("SELECT public.record_gateway_payment_event")) {
      transitionCalls += 1;
      if (transitionCalls === 1) throw new Error("temporary_database_failure");
      return [{ result: { handled: true, payment_attempt_id: "00000000-0000-4000-8000-000000000001", state: "captured" } }];
    }
    if (sql.startsWith("UPDATE public.payment_webhook_events") && sql.includes("status='received'")) return [{ retried: true }];
    return [];
  });
  const request = () => new Request("https://worker.test/webhooks/gateway", {
    method: "POST",
    body: JSON.stringify({ id: "event-retry", type: "captured", paymentReference: "pay-1", signed: true }),
  });

  await assert.rejects(() => handleGatewayWebhookRequest(request(), app, "org-1", adapter), /temporary_database_failure/);
  const response = await handleGatewayWebhookRequest(request(), app, "org-1", adapter);
  assert.equal(response.status, 202);
  assert.equal((await response.json()).duplicate, false);
  assert.equal(transitionCalls, 2);
});

test("rejects a reused provider event id when the raw payload changed", async () => {
  const app = database((sql) => {
    if (sql.startsWith("INSERT INTO public.payment_webhook_events")) return [];
    if (sql.startsWith("SELECT payload_hash")) return [{ payload_hash: "different-payload-hash" }];
    throw new Error(`unexpected_query:${sql}`);
  });
  const response = await handleGatewayWebhookRequest(
    new Request("https://worker.test/webhooks/gateway", {
      method: "POST",
      body: JSON.stringify({ id: "event-conflict", type: "captured", paymentReference: "pay-1", signed: true }),
    }),
    app,
    "org-1",
    adapter,
  );
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, "webhook_event_payload_conflict");
});
