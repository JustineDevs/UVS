import { withWorkerTransaction, type WorkerDatabaseClient } from "./database.ts";
import { createCommerceJob, type WorkerQueue } from "./queue.ts";

type PaymentOutboxRow = {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  retry_count: number;
};

/**
 * Publishes committed payment ledger events after the database transaction.
 * The lease is persisted before queue publication so a crashed dispatcher can
 * safely retry without losing the event.
 */
export async function dispatchPendingPaymentOutboxEvents(
  database: Pick<WorkerDatabaseClient, "query">,
  queue: WorkerQueue,
  limit = 50,
): Promise<{ claimed: number; published: number; failed: number }> {
  const claimed = await withWorkerTransaction(database, async (transaction) => {
    const result = await transaction.query<PaymentOutboxRow>(
      `WITH claim AS (
         SELECT id
         FROM public.outbox_events
         WHERE processed_at IS NULL
           AND (next_retry_at IS NULL OR next_retry_at <= now())
         ORDER BY created_at ASC, id ASC
         FOR UPDATE SKIP LOCKED
         LIMIT $1
       )
       UPDATE public.outbox_events AS event
       SET retry_count=event.retry_count+1,
           next_retry_at=now()+interval '5 minutes'
       FROM claim
       WHERE event.id=claim.id
       RETURNING event.id::text,event.aggregate_type,event.aggregate_id,
                 event.event_type,event.payload,event.retry_count`,
      [Math.max(1, Math.min(200, limit))],
    );
    return result.rows;
  });

  let published = 0;
  let failed = 0;
  for (const event of claimed) {
    try {
      await queue.send(createCommerceJob(
        "payment-ledger-event.v1",
        {
          eventId: event.id,
          aggregateType: event.aggregate_type,
          aggregateId: event.aggregate_id,
          eventType: event.event_type,
          payload: event.payload,
        },
        event.id as ReturnType<typeof crypto.randomUUID>,
      ));
      await database.query(
        `UPDATE public.outbox_events
         SET processed_at=now(),next_retry_at=NULL,last_error=NULL
         WHERE id=$1::uuid AND processed_at IS NULL`,
        [event.id],
      );
      published += 1;
    } catch (error) {
      await database.query(
        `UPDATE public.outbox_events
         SET last_error=$2,
             next_retry_at=now()+make_interval(mins => LEAST(60, 5 * GREATEST(retry_count, 1)))
         WHERE id=$1::uuid AND processed_at IS NULL`,
        [event.id, (error instanceof Error ? error.message : "queue_publish_failed").slice(0, 2_000)],
      );
      failed += 1;
    }
  }
  return { claimed: claimed.length, published, failed };
}

export function isPaymentLedgerEventJob(job: { name: string; payload: Record<string, unknown> }): boolean {
  return job.name === "payment-ledger-event.v1"
    && typeof job.payload.eventId === "string"
    && typeof job.payload.aggregateType === "string"
    && typeof job.payload.aggregateId === "string"
    && typeof job.payload.eventType === "string"
    && Boolean(job.payload.payload && typeof job.payload.payload === "object" && !Array.isArray(job.payload.payload));
}

/** Validates the durable event envelope at the consumer boundary. */
export async function handlePaymentLedgerEventJob(
  database: Pick<WorkerDatabaseClient, "query">,
  job: { name: string; payload: Record<string, unknown> },
): Promise<void> {
  if (!isPaymentLedgerEventJob(job)) throw new Error("invalid_payment_ledger_event_job");
  if (job.payload.eventType !== "cod.rto.requested" && job.payload.eventType !== "cod.rto.restock.requested") return;
  const payload = job.payload.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("invalid_cod_rto_workflow_payload");
  }
  const rtoPayload = payload as Record<string, unknown>;
  if (typeof rtoPayload.delivery_event_id !== "string" || typeof rtoPayload.order_id !== "string") {
    throw new Error("invalid_cod_rto_workflow_identity");
  }
  const isRestock = job.payload.eventType === "cod.rto.restock.requested";
  if (isRestock && typeof rtoPayload.inspection_id !== "string") {
    throw new Error("invalid_cod_rto_restock_identity");
  }
  await database.query(
    `INSERT INTO public.background_jobs (job_type,payload,status,progress,created_by)
     SELECT $3,$1::jsonb,'queued',0,'payment-outbox'
     WHERE NOT EXISTS (
       SELECT 1 FROM public.background_jobs
       WHERE job_type=$3
         AND payload->>'${isRestock ? "inspection_id" : "delivery_event_id"}'=$2
     )`,
    [JSON.stringify(rtoPayload), isRestock ? rtoPayload.inspection_id : rtoPayload.delivery_event_id, isRestock ? "fulfillment.cod_rto_restock" : "fulfillment.cod_rto_inspection"],
  );
}
