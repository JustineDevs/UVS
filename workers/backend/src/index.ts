import {
  BackendEnv,
  handleBackendRequest,
} from "./router.ts";
import { handleCommerceJobBatch, type CommerceJob } from "./queue.ts";
import { withWorkerDatabase } from "./database.ts";
import {
  handleInventoryReservationExpiryJob,
  handleNotificationDeliveryJob,
  isInventoryReservationExpiryJob,
  isNotificationDeliveryJob,
} from "./jobs.ts";
import { handleWorkerWebhookRequest, type QueuedWebhookPayload } from "./webhooks.ts";
import { processPancakeCatalogEvent, processPancakeCatalogReconcile } from "./pancake-catalog.ts";
import { handlePancakeOrderSagaEventJob } from "./pancake-order-saga.ts";
import { handlePaymentLedgerEventJob, isPaymentLedgerEventJob } from "./payment-outbox.ts";
import { enqueuePancakeCatalogReconciles } from "./cron.ts";
export * from "./gateway-webhooks.ts";
export * from "./hitpay.ts";
export * from "./cod-cash-reconciliation.ts";
export * from "./payment-settlement-reconciliation.ts";

export { handleBackendRequest } from "./router.ts";
export * from "./idempotency.ts";
export * from "./cart.ts";
export * from "./cart-merge.ts";
export * from "./inventory.ts";
export * from "./queue.ts";
export * from "./webhooks.ts";
export * from "./auth.ts";
export * from "./orders.ts";
export * from "./profile.ts";
export * from "./cms-admin.ts";
export * from "./navigation-admin.ts";
export * from "./announcement-admin.ts";
export * from "./blog-admin.ts";
export * from "./category-admin.ts";
export * from "./media-admin.ts";
export * from "./compliance.ts";
export * from "./jobs.ts";
export * from "./reviews.ts";
export * from "./public-marketing.ts";
export * from "./storefront-public.ts";
export * from "./order-preferences.ts";

interface WorkerEnv extends BackendEnv {
  COMMERCE_QUEUE?: Queue<CommerceJob>;
  COMMERCE_DEAD_LETTER_QUEUE?: Queue<unknown>;
}

async function handleNativeCommerceJob(
  job: CommerceJob,
  env: WorkerEnv,
): Promise<void> {
  if (job.name === "pancake-catalog-event.v1") {
    await withWorkerDatabase(env, (database) => processPancakeCatalogEvent(env, database, job), "app");
    return;
  }
  if (job.name === "pancake-catalog-reconcile.v1") {
    await withWorkerDatabase(env, (database) => processPancakeCatalogReconcile(env, database, job).then(() => undefined), "app");
    return;
  }
  if (job.name === "webhook-persistence") {
    const payload = job.payload as Partial<QueuedWebhookPayload>;
    if (
      payload.provider !== "pancake" ||
      typeof payload.rawBody !== "string" ||
      !payload.headers ||
      typeof payload.headers !== "object"
    ) {
      throw new Error("invalid_webhook_persistence_payload");
    }
    const provider = payload.provider;
    const response = await withWorkerDatabase(
      env,
      (database) =>
        handleWorkerWebhookRequest(
          new Request(`https://worker.internal/webhooks/${provider}`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              ...payload.headers,
            },
            body: payload.rawBody,
          }),
          database,
          provider,
          env,
        ),
      "app",
    );
    if (response.status >= 400)
      throw new Error(`webhook_persistence_failed:${response.status}`);
    return;
  }
  if (job.name === "pancake-order-saga-event.v1") {
    await withWorkerDatabase(env, (database) => handlePancakeOrderSagaEventJob(database, job), "app");
    return;
  }
  if (isPaymentLedgerEventJob(job)) {
    await withWorkerDatabase(env, (database) => handlePaymentLedgerEventJob(database, job), "app");
    return;
  }
  if (isInventoryReservationExpiryJob(job)) {
    await handleInventoryReservationExpiryJob(env, job);
    return;
  }
  if (isNotificationDeliveryJob(job)) {
    await handleNotificationDeliveryJob(env, job);
    return;
  }
  throw new Error(`unsupported_commerce_job:${job.name}`);
}

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleBackendRequest(request, env);
  },
  async queue(
    batch: MessageBatch<unknown>,
    env: WorkerEnv,
  ): Promise<void> {
    await handleCommerceJobBatch(
      batch.messages,
      (job) => handleNativeCommerceJob(job, env),
      env.COMMERCE_DEAD_LETTER_QUEUE
        ? async (message, error) => {
            await env.COMMERCE_DEAD_LETTER_QUEUE!.send({
              originalMessageId: message.id,
              attempts: message.attempts,
              body: message.body,
              error: error instanceof Error ? error.message : "commerce_job_failed",
              deadLetteredAt: new Date().toISOString(),
            });
          }
        : undefined,
    );
  },
  scheduled(
    _controller: ScheduledController,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): void {
    if (!env.COMMERCE_QUEUE) return;
    ctx.waitUntil(
      withWorkerDatabase(
        env,
        (database) => enqueuePancakeCatalogReconciles(database, env.COMMERCE_QUEUE!),
        "app",
      ),
    );
  },
};
