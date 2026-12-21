import type { WorkerDatabaseClient } from "./database.ts";
import { withWorkerTransaction } from "./database.ts";
import { createCommerceJob, type WorkerQueue } from "./queue.ts";

type PancakeOrderSagaState =
  | "accepted"
  | "external_created"
  | "projected"
  | "failed";

export type PancakeOrderSaga = {
  id: string;
  state: PancakeOrderSagaState;
  externalOrderId: string | null;
  externalStatus: number | null;
  externalStatusName: string | null;
};

type SagaRow = {
  id: string;
  state: PancakeOrderSagaState;
  external_order_id: string | null;
  external_status: number | null;
  external_status_name: string | null;
  request_hash: string;
};

type SagaEventRow = {
  id: string;
  organization_id: string;
  saga_id: string;
  event_type: string;
  event_version: number;
  payload: Record<string, unknown>;
  attempts: number;
  consumed_at?: string | null;
};

const PANCAKE_ORDER_SAGA_EVENT_TYPES = new Set([
  "order.create.requested",
  "order.external_created",
  "order.projected",
  "order.failed",
]);

function mapSaga(row: SagaRow): PancakeOrderSaga {
  return {
    id: row.id,
    state: row.state,
    externalOrderId: row.external_order_id,
    externalStatus: row.external_status,
    externalStatusName: row.external_status_name,
  };
}

async function readSaga(
  database: Pick<WorkerDatabaseClient, "query">,
  organizationId: string,
  idempotencyKey: string,
): Promise<SagaRow | null> {
  const result = await database.query<SagaRow>(
    `SELECT id::text,state,external_order_id,external_status,external_status_name,request_hash
     FROM public.pancake_order_sagas
     WHERE organization_id=$1 AND idempotency_key=$2`,
    [organizationId, idempotencyKey],
  );
  return result.rows[0] ?? null;
}

/** Starts or resumes the orchestrated order command without repeating an external create. */
export async function beginPancakeOrderSaga(
  database: Pick<WorkerDatabaseClient, "query">,
  input: {
    organizationId: string;
    idempotencyKey: string;
    requestHash: string;
    command: Record<string, unknown>;
  },
): Promise<PancakeOrderSaga> {
  return withWorkerTransaction(database, async (transaction) => {
    const existing = await readSaga(transaction, input.organizationId, input.idempotencyKey);
    if (existing) {
      if (existing.request_hash !== input.requestHash) throw new Error("pancake_order_saga_conflict");
      return mapSaga(existing);
    }
    await transaction.query(
    `INSERT INTO public.pancake_order_sagas
      (organization_id,idempotency_key,request_hash,state,command)
     VALUES ($1,$2,$3,'accepted',$4::jsonb)
     ON CONFLICT (organization_id,idempotency_key) DO NOTHING`,
    [
      input.organizationId,
      input.idempotencyKey,
      input.requestHash,
      JSON.stringify(input.command),
    ],
    );
    const created = await readSaga(transaction, input.organizationId, input.idempotencyKey);
    if (!created) throw new Error("pancake_order_saga_unavailable");
    await transaction.query(
    `INSERT INTO public.pancake_order_saga_events
      (organization_id,saga_id,event_type,event_version,payload)
     VALUES ($1,$2,'order.create.requested',1,$3::jsonb)
     ON CONFLICT (saga_id,event_type,event_version) DO NOTHING`,
    [input.organizationId, created.id, JSON.stringify(input.command)],
    );
    return mapSaga(created);
  });
}

export async function markPancakeOrderExternalCreated(
  database: Pick<WorkerDatabaseClient, "query">,
  input: {
    organizationId: string;
    sagaId: string;
    externalOrderId: string;
    status: number | null;
    statusName: string | null;
  },
): Promise<void> {
  await withWorkerTransaction(database, async (transaction) => {
    await transaction.query(
      `UPDATE public.pancake_order_sagas
       SET state='external_created',external_order_id=$3,external_status=$4,
           external_status_name=$5,attempts=attempts+1,updated_at=now()
       WHERE organization_id=$1 AND id=$2::uuid`,
      [
        input.organizationId,
        input.sagaId,
        input.externalOrderId,
        input.status,
        input.statusName,
      ],
    );
    await transaction.query(
      `INSERT INTO public.pancake_order_saga_events
        (organization_id,saga_id,event_type,event_version,payload)
       VALUES ($1,$2::uuid,'order.external_created',1,$3::jsonb)
       ON CONFLICT (saga_id,event_type,event_version) DO NOTHING`,
      [
        input.organizationId,
        input.sagaId,
        JSON.stringify({
          externalOrderId: input.externalOrderId,
          status: input.status,
          statusName: input.statusName,
        }),
      ],
    );
  });
}

export async function markPancakeOrderProjected(
  database: Pick<WorkerDatabaseClient, "query">,
  input: { organizationId: string; sagaId: string; externalOrderId: string },
): Promise<void> {
  await withWorkerTransaction(database, async (transaction) => {
    await transaction.query(
      `UPDATE public.pancake_order_sagas
       SET state='projected',last_error=NULL,next_attempt_at=NULL,updated_at=now()
       WHERE organization_id=$1 AND id=$2::uuid AND external_order_id=$3`,
      [input.organizationId, input.sagaId, input.externalOrderId],
    );
    await transaction.query(
      `INSERT INTO public.pancake_order_saga_events
        (organization_id,saga_id,event_type,event_version,payload)
       VALUES ($1,$2::uuid,'order.projected',1,$3::jsonb)
       ON CONFLICT (saga_id,event_type,event_version) DO NOTHING`,
      [
        input.organizationId,
        input.sagaId,
        JSON.stringify({ externalOrderId: input.externalOrderId }),
      ],
    );
  });
}

export async function markPancakeOrderSagaFailed(
  database: Pick<WorkerDatabaseClient, "query">,
  input: { organizationId: string; sagaId: string; error: string },
): Promise<void> {
  await withWorkerTransaction(database, async (transaction) => {
    const error = input.error.slice(0, 2_000);
    await transaction.query(
      `UPDATE public.pancake_order_sagas
       SET state='failed',last_error=$3,next_attempt_at=now()+interval '1 minute',updated_at=now()
       WHERE organization_id=$1 AND id=$2::uuid`,
      [input.organizationId, input.sagaId, error],
    );
    await transaction.query(
      `INSERT INTO public.pancake_order_saga_events
        (organization_id,saga_id,event_type,event_version,payload)
       VALUES ($1,$2::uuid,'order.failed',1,$3::jsonb)
       ON CONFLICT (saga_id,event_type,event_version) DO NOTHING`,
      [input.organizationId, input.sagaId, JSON.stringify({ error })],
    );
  });
}

/**
 * Claims due saga events with a short lease, publishes them to the commerce
 * queue, and only then marks them published. A crashed dispatcher can safely
 * retry after the lease expires; consumers must remain idempotent by event id.
 */
export async function dispatchPendingPancakeOrderSagaEvents(
  database: Pick<WorkerDatabaseClient, "query">,
  queue: WorkerQueue,
  limit = 50,
): Promise<{ claimed: number; published: number; failed: number }> {
  const claimed = await withWorkerTransaction(database, async (transaction) => {
    const result = await transaction.query<SagaEventRow>(
      `WITH claim AS (
         SELECT id
         FROM public.pancake_order_saga_events
         WHERE published_at IS NULL
           AND (next_attempt_at IS NULL OR next_attempt_at <= now())
         ORDER BY occurred_at ASC, id ASC
         FOR UPDATE SKIP LOCKED
         LIMIT $1
       )
       UPDATE public.pancake_order_saga_events AS event
       SET attempts=event.attempts+1,
           next_attempt_at=now()+interval '5 minutes'
       FROM claim
       WHERE event.id=claim.id
       RETURNING event.id::text,event.organization_id,event.saga_id::text,
                 event.event_type,event.event_version,event.payload,event.attempts`,
      [Math.max(1, Math.min(200, limit))],
    );
    return result.rows;
  });

  let published = 0;
  let failed = 0;
  for (const event of claimed) {
    try {
      await queue.send(createCommerceJob(
        "pancake-order-saga-event.v1",
        {
          eventId: event.id,
          organizationId: event.organization_id,
          sagaId: event.saga_id,
          eventType: event.event_type,
          eventVersion: event.event_version,
          payload: event.payload,
        },
        event.id as ReturnType<typeof crypto.randomUUID>,
      ));
      await database.query(
        `UPDATE public.pancake_order_saga_events
         SET published_at=now(),next_attempt_at=NULL,last_error=NULL
         WHERE id=$1::uuid AND published_at IS NULL`,
        [event.id],
      );
      published += 1;
    } catch (error) {
      await database.query(
        `UPDATE public.pancake_order_saga_events
         SET last_error=$2,next_attempt_at=now()+make_interval(mins => LEAST(60, 5 * GREATEST(attempts, 1)))
         WHERE id=$1::uuid AND published_at IS NULL`,
        [event.id, (error instanceof Error ? error.message : "queue_publish_failed").slice(0, 2_000)],
      );
      failed += 1;
    }
  }
  return { claimed: claimed.length, published, failed };
}

export async function handlePancakeOrderSagaEventJob(
  database: Pick<WorkerDatabaseClient, "query">,
  job: { name: string; payload: Record<string, unknown> },
): Promise<void> {
  if (job.name !== "pancake-order-saga-event.v1") throw new Error("unsupported_pancake_order_saga_job");
  const eventId = typeof job.payload.eventId === "string" ? job.payload.eventId : "";
  const organizationId = typeof job.payload.organizationId === "string" ? job.payload.organizationId : "";
  const sagaId = typeof job.payload.sagaId === "string" ? job.payload.sagaId : "";
  const eventType = typeof job.payload.eventType === "string" ? job.payload.eventType : "";
  const eventVersion = typeof job.payload.eventVersion === "number" ? job.payload.eventVersion : 0;
  if (!eventId || !organizationId || !sagaId || !PANCAKE_ORDER_SAGA_EVENT_TYPES.has(eventType) || !Number.isInteger(eventVersion) || eventVersion < 1) {
    throw new Error("invalid_pancake_order_saga_event_job");
  }
  const result = await database.query(
    `SELECT id
     FROM public.pancake_order_saga_events
     WHERE id=$1::uuid
       AND organization_id=$2
       AND saga_id=$3::uuid
       AND event_type=$4
       AND event_version=$5
       AND published_at IS NOT NULL`,
    [eventId, organizationId, sagaId, eventType, eventVersion],
  );
  if (!result.rows[0]) throw new Error("pancake_order_saga_event_not_published");
  await database.query(
    `UPDATE public.pancake_order_saga_events
     SET consumed_at=COALESCE(consumed_at, now())
     WHERE id=$1::uuid
       AND organization_id=$2
       AND saga_id=$3::uuid
       AND event_type=$4
       AND event_version=$5
       AND published_at IS NOT NULL`,
    [eventId, organizationId, sagaId, eventType, eventVersion],
  );
}
