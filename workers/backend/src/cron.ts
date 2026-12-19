import { withWorkerDatabase, type WorkerDatabaseClient, type WorkerDatabaseEnv } from "./database.ts";
import { handlePancakeStorefrontProductRequest } from "./pancake-catalog.ts";
import { runCampaignSweep } from "./campaigns-cron.ts";
import { runMediaStorageCleanupSweep } from "./media-storage-cleanup.ts";
import { sweepPancakeCatalogInbox } from "./pancake-catalog.ts";
import { createCommerceJob } from "./queue.ts";
import { dispatchPendingPancakeOrderSagaEvents } from "./pancake-order-saga.ts";
import { dispatchPendingPaymentOutboxEvents } from "./payment-outbox.ts";
import { runCodCashReconciliation } from "./cod-cash-reconciliation.ts";

export type WorkerCronEnv = WorkerDatabaseEnv & {
  DEFAULT_ORGANIZATION_ID?: string;
  CRON_SECRET?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  RESEND_FROM?: string;
  PUBLIC_SITE_URL?: string;
  SUPABASE_URL?: string;
  SUPABASE_STORAGE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  fetch?: typeof fetch;
  COMMERCE_QUEUE?: import("./queue.ts").WorkerQueue;
};

export async function enqueuePancakeCatalogReconciles(
  app: WorkerDatabaseClient,
  queue: import("./queue.ts").WorkerQueue,
): Promise<{ ok: true; bindings: number; enqueued: number }> {
  const bindings = await app.query<{ organization_id: string; shop_id: string }>(
    `SELECT organization_id, shop_id
     FROM public.pancake_catalog_shop_bindings
     WHERE enabled = true
       AND (reconcile_status <> 'running' OR reconcile_started_at < now() - interval '15 minutes')
       AND (reconcile_completed_at IS NULL OR reconcile_completed_at < now() - interval '15 minutes')
     ORDER BY updated_at ASC
     LIMIT 100`,
  );
  let enqueued = 0;
  for (const binding of bindings.rows) {
    try {
      await queue.send(createCommerceJob("pancake-catalog-reconcile.v1", {
        organizationId: binding.organization_id,
        shopId: binding.shop_id,
        limit: 100,
      }));
      enqueued += 1;
    } catch {
      // Keep the binding eligible for the next sweep when queue delivery fails.
    }
  }
  return { ok: true, bindings: bindings.rows.length, enqueued };
}

async function runCheckoutInventoryHoldExpiry(
  app: WorkerDatabaseClient,
): Promise<{ ok: true; released: number }> {
  const result = await app.query<{ count: number }>(
    "SELECT public.expire_checkout_inventory_holds(500)::integer AS count",
  );
  return { ok: true, released: Number(result.rows[0]?.count ?? 0) };
}

async function runGatewayPaymentRecovery(
  app: WorkerDatabaseClient,
): Promise<{ ok: true; reviewed: number }> {
  const result = await app.query<{ id: string }>(
    `UPDATE public.payment_attempts
     SET status='needs_review', checkout_state='needs_review', risk_state='review',
         last_error='gateway_authorization_timeout', updated_at=now()
     WHERE payment_method='gateway'
       AND collection_state='authorizing'
       AND updated_at < now() - interval '15 minutes'
       AND status NOT IN ('completed','cancelled','failed','refunded','needs_review')
     RETURNING id::text`,
  );
  return { ok: true, reviewed: result.rows.length };
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

async function equalSecret(expected: string, actual: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
    crypto.subtle.digest("SHA-256", encoder.encode(actual)),
  ]);
  const a = new Uint8Array(left);
  const b = new Uint8Array(right);
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

export async function runBackInStockSweep(
  app: WorkerDatabaseClient,
  env: WorkerCronEnv,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true; inspected: number; sent: number; failed: number }> {
  const subscriptions = await app.query<{ id: string; email: string; product_id: string; product_slug: string; variant_id: string | null }>(
    `SELECT id::text, email, product_id, product_slug, variant_id
     FROM public.back_in_stock_notifications
     WHERE notified = false AND product_slug IS NOT NULL
     ORDER BY created_at ASC LIMIT 100`,
  );
  let sent = 0;
  let failed = 0;
  const productAvailability = new Map<string, Set<string>>();
  for (const subscription of subscriptions.rows) {
    const key = `${subscription.product_id}:${subscription.product_slug}`;
    let availableVariants = productAvailability.get(key);
    if (!availableVariants) {
      const response = await handlePancakeStorefrontProductRequest(
        new Request(`https://worker/store/pancake/products/${encodeURIComponent(subscription.product_slug)}`),
        app,
        env,
        subscription.product_slug,
      );
      if (!response.ok) continue;
      const result = await response.json() as { product?: { id?: string; variants?: Array<Record<string, unknown>> } };
      if (result.product?.id !== subscription.product_id) continue;
      availableVariants = new Set((result.product.variants ?? [])
        .filter((variant) => Number(variant.inventory_quantity) > 0)
        .map((variant) => String(variant.id ?? ""))
        .filter(Boolean));
      productAvailability.set(key, availableVariants);
    }
    if (!availableVariants.size || subscription.variant_id && !availableVariants.has(subscription.variant_id)) continue;

    const idempotencyKey = `back_in_stock:${subscription.id}`;
    const existing = await app.query<{ id: string; status: string }>(
      `INSERT INTO public.public_delivery_attempts
         (delivery_kind, aggregate_id, recipient, provider, idempotency_key, status)
       VALUES ('back_in_stock', $1, $2, 'resend', $3, 'queued')
       ON CONFLICT (idempotency_key) DO UPDATE SET recipient = EXCLUDED.recipient
       RETURNING id::text, status`,
      [subscription.id, subscription.email, idempotencyKey],
    );
    const attempt = existing.rows[0];
    if (!attempt || attempt.status === "sent" || attempt.status === "suppressed") continue;
    const claim = await app.query<{ id: string; attempts: number }>(
      `UPDATE public.public_delivery_attempts
       SET status='retry',attempts=attempts+1,last_attempt_at=now(),next_attempt_at=now()+interval '2 minutes'
       WHERE id=$1 AND status IN ('queued','retry','failed') AND attempts < 8
         AND (next_attempt_at IS NULL OR next_attempt_at <= now())
       RETURNING id::text, attempts`,
      [attempt.id],
    );
    if (!claim.rows[0]) continue;

    const unsubscribe = await app.query<{ found: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM public.marketing_preferences
       WHERE lower(email)=lower($1) AND channel='email' AND consent_status='unsubscribed') AS found`,
      [subscription.email],
    );
    if (unsubscribe.rows[0]?.found) {
      await app.query("UPDATE public.public_delivery_attempts SET status='suppressed',suppression_reason='recipient_unsubscribed' WHERE id=$1", [attempt.id]);
      await app.query("UPDATE public.back_in_stock_notifications SET notified=true,notified_at=now() WHERE id=$1 AND notified=false", [subscription.id]);
      continue;
    }
    if (!env.RESEND_API_KEY?.trim()) throw new Error("resend_not_configured");
      const productUrl = `${(env.PUBLIC_SITE_URL || "https://uvmusicstore.shop").replace(/\/$/, "")}/shop/${encodeURIComponent(subscription.product_slug)}`;
    try {
      const response = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          from: env.RESEND_FROM_EMAIL?.trim() || env.RESEND_FROM?.trim() || "noreply@universal-music-store.com",
          to: [subscription.email],
          subject: "An item you wanted is back in stock",
          html: `<p>${subscription.product_slug} is back in stock.</p><p><a href="${productUrl}">Shop now</a></p>`,
        }),
      });
      const payload = await response.json().catch(() => ({})) as { id?: unknown; message?: unknown };
      if (!response.ok || typeof payload.id !== "string") throw new Error("resend_rejected");
      await app.query("UPDATE public.public_delivery_attempts SET status='sent',provider_message_id=$2,sent_at=now(),last_error=NULL,next_attempt_at=NULL,last_attempt_at=now() WHERE id=$1", [attempt.id, payload.id]);
      await app.query("UPDATE public.back_in_stock_notifications SET notified=true,notified_at=now() WHERE id=$1 AND notified=false", [subscription.id]);
      sent += 1;
    } catch {
      await app.query("UPDATE public.public_delivery_attempts SET status=CASE WHEN attempts >= 8 THEN 'failed' ELSE 'retry' END,last_error='provider_request_failed',next_attempt_at=CASE WHEN attempts >= 8 THEN NULL ELSE now()+interval '5 minutes' END WHERE id=$1", [attempt.id]);
      failed += 1;
    }
  }
  return { ok: true, inspected: subscriptions.rows.length, sent, failed };
}

export async function handleWorkerCronRequest(request: Request, env: WorkerCronEnv): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const configured = env.CRON_SECRET?.trim();
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim()
    || request.headers.get("x-cron-secret")?.trim() || "";
  if (!configured || !provided || !(await equalSecret(configured, provided))) return json({ error: "unauthorized" }, 401);
  const task = new URL(request.url).pathname.match(/^\/internal\/cron\/([a-z-]+)$/)?.[1];
  try {
    if (task === "back-in-stock") {
      if (!env.RESEND_API_KEY?.trim()) return json({ error: "back_in_stock_delivery_not_configured" }, 503);
      return await withWorkerDatabase(env, async (app) => json(await runBackInStockSweep(app, env)), "app");
    }
    if (task === "campaigns") {
      return await withWorkerDatabase(env, async (app) => json(await runCampaignSweep(app, env)), "app");
    }
    if (task === "media-storage-cleanup") {
      return await withWorkerDatabase(env, async (app) => json(await runMediaStorageCleanupSweep(app, env, env.fetch)), "app");
    }
    if (task === "pancake-catalog-sweeper") {
      if (!env.COMMERCE_QUEUE) return json({ error: "pancake_catalog_queue_unavailable" }, 503);
      return await withWorkerDatabase(env, (app) => sweepPancakeCatalogInbox(app, env.COMMERCE_QUEUE!).then(json), "app");
    }
    if (task === "pancake-catalog-reconcile") {
      if (!env.COMMERCE_QUEUE) return json({ error: "pancake_catalog_queue_unavailable" }, 503);
      return await withWorkerDatabase(env, (app) => enqueuePancakeCatalogReconciles(app, env.COMMERCE_QUEUE!).then(json), "app");
    }
    if (task === "pancake-order-saga-outbox") {
      if (!env.COMMERCE_QUEUE) return json({ error: "pancake_order_saga_queue_unavailable" }, 503);
      return await withWorkerDatabase(env, (app) => dispatchPendingPancakeOrderSagaEvents(app, env.COMMERCE_QUEUE!).then(json), "app");
    }
    if (task === "inventory-holds") {
      return await withWorkerDatabase(env, (app) => runCheckoutInventoryHoldExpiry(app).then(json), "app");
    }
    if (task === "payment-recovery") {
      return await withWorkerDatabase(env, (app) => runGatewayPaymentRecovery(app).then(json), "app");
    }
    if (task === "payment-outbox") {
      if (!env.COMMERCE_QUEUE) return json({ error: "queue_unavailable" }, 503);
      return await withWorkerDatabase(env, (app) => dispatchPendingPaymentOutboxEvents(app, env.COMMERCE_QUEUE!).then(json), "app");
    }
    if (task === "cod-cash-reconciliation") {
      const to = new Date();
      const from = new Date(to.getTime() - 24 * 60 * 60 * 1000);
      return await withWorkerDatabase(env, (app) => runCodCashReconciliation(
        app,
        env.DEFAULT_ORGANIZATION_ID?.trim() || "default",
        { from, to },
      ).then(json), "app");
    }
    return json({ error: "cron_task_not_found" }, 404);
  } catch {
    return json({ error: "cron_task_unavailable" }, 503);
  }
}
