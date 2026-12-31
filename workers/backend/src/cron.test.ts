import assert from "node:assert/strict";
import test from "node:test";
import { enqueuePancakeCatalogReconciles, enqueuePancakePreviewSmokeReconcile, handleWorkerCronRequest, runBackInStockSweep, runGatewayPaymentRecovery } from "./cron.ts";
import { dispatchPendingPaymentOutboxEvents } from "./payment-outbox.ts";
import type { WorkerDatabaseClient } from "./database.ts";

function database(responder: (_sql: string, _values: readonly unknown[]) => Record<string, unknown>[] = () => []): WorkerDatabaseClient {
  return {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      const rows = responder(sql, values) as T[];
      return { rows, rowCount: rows.length };
    },
    async end() {},
  };
}

test("cron endpoint restricts methods and task names", async () => {
  const env = { CRON_SECRET: "secret" };
  const headers = { Authorization: "Bearer secret" };
  assert.equal((await handleWorkerCronRequest(new Request("https://worker.test/internal/cron/campaigns", { method: "POST", headers }), env)).status, 405);
  assert.equal((await handleWorkerCronRequest(new Request("https://worker.test/internal/cron/unknown", { headers }), env)).status, 404);
});

test("payment recovery reconciles an authoritative HitPay completion before timeout review", async () => {
  const statements: string[] = [];
  const app = database((sql) => {
    statements.push(sql);
    if (sql.startsWith("SELECT id::text,provider_payment_id")) {
      return [{ id: "00000000-0000-4000-8000-000000000001", provider_payment_id: "request-1", order_id: "order-1", amount_minor: 299100, currency: "PHP" }];
    }
    if (sql.startsWith("UPDATE public.payment_attempts") && sql.includes("gateway_authorization_timeout")) return [];
    return [];
  });
  const result = await runGatewayPaymentRecovery(app, {
    APP_ENV: "production",
    DEFAULT_ORGANIZATION_ID: "uvs-production",
    HITPAY_API_KEY: "sandbox-key",
    HITPAY_API_BASE_URL: "https://api.hit-pay.com",
    fetch: async () => new Response(JSON.stringify({ id: "request-1", status: "completed", amount: "2991.00", currency: "PHP", reference_number: "order-1" }), { status: 200 }),
  });
  assert.deepEqual(result, { ok: true, reconciled: 1, reviewed: 0, failed: 0 });
  assert.ok(statements.some((sql) => sql.includes("record_gateway_payment_event")));
});

test("payment recovery includes authorized attempts after a completion callback gap", async () => {
  const statements: string[] = [];
  const app = database((sql) => {
    statements.push(sql);
    if (sql.startsWith("SELECT id::text,provider_payment_id")) {
      return [{ id: "00000000-0000-4000-8000-000000000003", provider_payment_id: "request-3", order_id: "order-3", amount_minor: 299100, currency: "PHP" }];
    }
    return [];
  });
  const result = await runGatewayPaymentRecovery(app, {
    APP_ENV: "production",
    DEFAULT_ORGANIZATION_ID: "uvs-production",
    HITPAY_API_KEY: "sandbox-key",
    fetch: async () => new Response(JSON.stringify({ id: "request-3", status: "completed", amount: "2991.00", currency: "PHP", reference_number: "order-3" }), { status: 200 }),
  });
  assert.deepEqual(result, { ok: true, reconciled: 1, reviewed: 0, failed: 0 });
  assert.match(statements[0] ?? "", /collection_state IN \('authorizing','authorized'\)/);
  assert.ok(statements.some((sql) => sql.includes("collection_state IN ('authorizing','authorized')")));
});

test("local payment recovery refuses any HitPay lookup before database access", async () => {
  let queries = 0;
  const app = database(() => {
    queries += 1;
    return [];
  });
  await assert.rejects(
    runGatewayPaymentRecovery(app, {
      APP_ENV: "dev",
      DEFAULT_ORGANIZATION_ID: "uvs-preview",
      HITPAY_API_KEY: "stale-local-key",
      fetch: async () => new Response("{}", { status: 200 }),
    }),
    /external_mutation_blocked:hitpay:/,
  );
  assert.equal(queries, 0);
});

test("payment recovery moves a provider mismatch to review without applying payment", async () => {
  const statements: string[] = [];
  const app = database((sql) => {
    statements.push(sql);
    if (sql.startsWith("SELECT id::text,provider_payment_id")) {
      return [{ id: "00000000-0000-4000-8000-000000000002", provider_payment_id: "request-2", order_id: "order-2", amount_minor: 299100, currency: "PHP" }];
    }
    return [];
  });
  const result = await runGatewayPaymentRecovery(app, {
    APP_ENV: "production",
    DEFAULT_ORGANIZATION_ID: "uvs-production",
    HITPAY_API_KEY: "sandbox-key",
    fetch: async () => new Response(JSON.stringify({ id: "request-2", status: "completed", amount: "1.00", currency: "PHP", reference_number: "order-2" }), { status: 200 }),
  });
  assert.deepEqual(result, { ok: true, reconciled: 0, reviewed: 0, failed: 1 });
  assert.ok(statements.some((sql) => sql.includes("gateway_status_mismatch")));
  assert.equal(statements.some((sql) => sql.includes("record_gateway_payment_event")), false);
});

test("payment outbox publishes committed events with a durable retry lease", async () => {
  const statements: string[] = [];
  const app = database((sql) => {
    statements.push(sql);
    if (sql.includes("RETURNING event.id::text,event.aggregate_type")) {
      return [{
        id: "00000000-0000-4000-8000-000000000001",
        aggregate_type: "payment_attempt",
        aggregate_id: "payment-1",
        event_type: "payment.ledger.recorded",
        payload: { transaction_id: "transaction-1" },
        retry_count: 1,
      }];
    }
    return [];
  });
  const sent: unknown[] = [];
  const result = await dispatchPendingPaymentOutboxEvents(app, { async send(job: unknown) { sent.push(job); } });
  assert.deepEqual(result, { claimed: 1, published: 1, failed: 0 });
  assert.match(statements.find((sql) => sql.includes("FOR UPDATE SKIP LOCKED")) ?? "", /FOR UPDATE SKIP LOCKED/);
  assert.match(statements.at(-1) ?? "", /processed_at=now()/);
  assert.equal((sent[0] as { name: string }).name, "payment-ledger-event.v1");
});

test("catalog reconciliation sweep enqueues eligible bindings", async () => {
  const statements: string[] = [];
  const sent: unknown[] = [];
  const app = database((sql) => {
    statements.push(sql);
    return [{ organization_id: "org-a", shop_id: "shop-a" }];
  });
  const queue = { async send(job: unknown) { sent.push(job); } };
  const result = await enqueuePancakeCatalogReconciles(app, queue);
  assert.deepEqual(result, { ok: true, bindings: 1, enqueued: 1 });
  assert.match(statements[0], /reconcile_status <> 'running'/);
  assert.match(statements[0], /reconcile_completed_at IS NULL OR reconcile_completed_at < now\(\) - interval '15 minutes'/);
  assert.equal((sent[0] as { name: string }).name, "pancake-catalog-reconcile.v1");
  assert.deepEqual((sent[0] as { payload: unknown }).payload, { organizationId: "org-a", shopId: "shop-a", limit: 100 });
});

test("Preview smoke reconciliation scopes and enqueues only the configured Preview shop", async () => {
  const statements: string[] = [];
  const sent: unknown[] = [];
  const app = database((sql) => {
    statements.push(sql);
    return [{ organization_id: "uvs-preview", shop_id: "1943092442" }];
  });
  const result = await enqueuePancakePreviewSmokeReconcile(app, { async send(job: unknown) { sent.push(job); } });
  assert.deepEqual(result, { ok: true, bindings: 1, enqueued: 1 });
  assert.match(statements[0] ?? "", /^UPDATE public\.pancake_catalog_shop_bindings/u);
  assert.match(statements[0] ?? "", /organization_id = 'uvs-preview'/);
  assert.match(statements[0] ?? "", /shop_id = '1943092442'/);
  assert.match(statements[0] ?? "", /reconcile_cursor=NULL/u);
  assert.match(statements[0] ?? "", /reconcile_updated_since=NULL/u);
  assert.match(statements[0] ?? "", /reconcile_last_fetched_count=0/u);
  assert.match(statements[0] ?? "", /reconcile_last_applied_count=0/u);
  assert.match(statements[0] ?? "", /reconcile_status <> 'running'/u);
  assert.match(statements[0] ?? "", /RETURNING organization_id, shop_id/u);
  assert.deepEqual((sent[0] as { payload: unknown }).payload, { organizationId: "uvs-preview", shopId: "1943092442", limit: 100 });
});

test("Preview smoke reconciliation endpoint requires the Preview dev runtime", async () => {
  const queue = { async send() {} };
  const request = new Request("https://worker.test/internal/cron/pancake-catalog-reconcile?scope=preview-smoke", { headers: { Authorization: "Bearer secret" } });
  const productionResponse = await handleWorkerCronRequest(request, { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", CRON_SECRET: "secret", COMMERCE_QUEUE: queue });
  assert.equal(productionResponse.status, 403);
  assert.deepEqual(await productionResponse.json(), { error: "preview_smoke_scope_unavailable" });
});

test("campaign cron dispatch is Worker-owned and fails closed without APP Hyperdrive", async () => {
  const response = await handleWorkerCronRequest(
    new Request("https://worker.test/internal/cron/campaigns", { headers: { Authorization: "Bearer secret" } }),
    { CRON_SECRET: "secret" },
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "cron_task_unavailable" });
});

test("back-in-stock only sends for the exact published product variant with positive stock", async () => {
  const statements: string[] = [];
  const app = database((sql) => {
    statements.push(sql);
    if (sql.startsWith("SELECT id::text, email, product_id")) return [
      { id: "sub-in-stock", email: "buyer@example.test", product_id: "prod-1", product_slug: "canary", variant_id: "variant-in" },
      { id: "sub-out-of-stock", email: "buyer2@example.test", product_id: "prod-1", product_slug: "canary", variant_id: "variant-out" },
    ];
    if (sql.startsWith("SELECT shop_id")) return [{ shop_id: "shop-1" }];
    if (sql.startsWith("SELECT v.pancake_product_id")) return [
      { pancake_product_id: "prod-1", pancake_variation_id: "variant-in", name: "Canary", remain_quantity: 2, availability: "available" },
      { pancake_product_id: "prod-1", pancake_variation_id: "variant-out", name: "Canary", remain_quantity: 0, availability: "unavailable" },
    ];
    if (sql.startsWith("INSERT INTO public.public_delivery_attempts")) return [{ id: "attempt-1", status: "queued", next_attempt_at: null }];
    if (sql.startsWith("UPDATE public.public_delivery_attempts") && sql.includes("attempts=attempts+1")) return [{ id: "attempt-1", attempts: 1 }];
    if (sql.startsWith("SELECT EXISTS")) return [{ found: false }];
    return [];
  });
  const requests: Request[] = [];
  const result = await runBackInStockSweep(app, { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", RESEND_API_KEY: "test-key" }, async (input, init) => {
    requests.push(new Request(input, init));
    return Response.json({ id: "resend-1" });
  });
  assert.deepEqual(result, { ok: true, inspected: 2, sent: 1, failed: 0 });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].headers.get("Idempotency-Key"), "back_in_stock:sub-in-stock");
  assert.equal(statements.filter((sql) => sql.startsWith("UPDATE public.back_in_stock_notifications")).length, 1);
  const claim = statements.find((sql) => sql.startsWith("UPDATE public.public_delivery_attempts"));
  assert.match(claim ?? "", /status IN \('queued','retry','failed'\)/);
  assert.match(claim ?? "", /attempts < 8/);
  assert.match(claim ?? "", /next_attempt_at IS NULL OR next_attempt_at <= now\(\)/);
});

test("back-in-stock suppresses unsubscribed recipients without sending", async () => {
  const app = database((sql) => {
    if (sql.startsWith("SELECT id::text, email, product_id")) return [{ id: "sub-1", email: "buyer@example.test", product_id: "prod-1", product_slug: "canary", variant_id: null }];
    if (sql.startsWith("SELECT shop_id")) return [{ shop_id: "shop-1" }];
    if (sql.startsWith("SELECT v.pancake_product_id")) return [{ pancake_product_id: "prod-1", pancake_variation_id: "variant-in", name: "Canary", remain_quantity: 2, availability: "available" }];
    if (sql.startsWith("INSERT INTO public.public_delivery_attempts")) return [{ id: "attempt-1", status: "queued", next_attempt_at: null }];
    if (sql.startsWith("UPDATE public.public_delivery_attempts") && sql.includes("attempts=attempts+1")) return [{ id: "attempt-1", attempts: 1 }];
    if (sql.startsWith("SELECT EXISTS")) return [{ found: true }];
    return [];
  });
  let sends = 0;
  const result = await runBackInStockSweep(app, { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", RESEND_API_KEY: "test-key" }, async () => { sends += 1; return Response.json({ id: "unexpected" }); });
  assert.deepEqual(result, { ok: true, inspected: 1, sent: 0, failed: 0 });
  assert.equal(sends, 0);
});

test("overlapping back-in-stock sweeps atomically claim one delivery", async () => {
  let claimed = false;
  let sends = 0;
  const app = database((sql) => {
    if (sql.startsWith("SELECT id::text, email, product_id")) return [{ id: "sub-1", email: "buyer@example.test", product_id: "prod-1", product_slug: "canary", variant_id: null }];
    if (sql.startsWith("SELECT shop_id")) return [{ shop_id: "shop-1" }];
    if (sql.startsWith("SELECT v.pancake_product_id")) return [{ pancake_product_id: "prod-1", pancake_variation_id: "variant-in", name: "Canary", remain_quantity: 2, availability: "available" }];
    if (sql.startsWith("INSERT INTO public.public_delivery_attempts")) return [{ id: "attempt-1", status: "queued" }];
    if (sql.startsWith("UPDATE public.public_delivery_attempts") && sql.includes("attempts=attempts+1")) {
      if (claimed) return [];
      claimed = true;
      return [{ id: "attempt-1", attempts: 1 }];
    }
    if (sql.startsWith("SELECT EXISTS")) return [{ found: false }];
    return [];
  });
  const fetcher: typeof fetch = async () => {
    sends += 1;
    await Promise.resolve();
    return Response.json({ id: "resend-1" });
  };

  const results = await Promise.all([
    runBackInStockSweep(app, { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", RESEND_API_KEY: "test-key" }, fetcher),
    runBackInStockSweep(app, { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", RESEND_API_KEY: "test-key" }, fetcher),
  ]);

  assert.equal(sends, 1);
  assert.equal(results.reduce((total, result) => total + result.sent, 0), 1);
});

test("local simulation blocks back-in-stock delivery before database work or Resend", async () => {
  let queried = false;
  let sent = false;
  const app = database(() => { queried = true; return []; });
  await assert.rejects(
    () => runBackInStockSweep(app, {
      APP_ENV: "dev",
      UVS_E2E_LOCAL: "1",
      UVS_STRESS_PROFILE: "local-simulated",
      RESEND_API_KEY: "test-key",
    }, async () => { sent = true; return Response.json({ id: "unexpected" }); }),
    /external_mutation_blocked:resend:/,
  );
  assert.equal(queried, false);
  assert.equal(sent, false);
});
