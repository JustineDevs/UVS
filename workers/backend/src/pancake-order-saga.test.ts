import assert from "node:assert/strict";
import test from "node:test";
import {
  beginPancakeOrderSaga,
  dispatchPendingPancakeOrderSagaEvents,
  handlePancakeOrderSagaEventJob,
  markPancakeOrderExternalCreated,
  markPancakeOrderSagaFailed,
  markPancakeOrderProjected,
} from "./pancake-order-saga.ts";

test("order saga resumes an external order without creating a second one", async () => {
  const queries: string[] = [];
  let sagaRow: Record<string, unknown> | null = null;
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      queries.push(sql);
      if (sql.includes("FROM public.pancake_order_sagas"))
        return {
          rows: sagaRow ? [sagaRow] : [],
          rowCount: sagaRow ? 1 : 0,
        } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("INSERT INTO public.pancake_order_sagas")) {
        sagaRow = {
          id: "00000000-0000-4000-8000-000000000001",
          state: "accepted",
          external_order_id: null,
          external_status: null,
          external_status_name: null,
          request_hash: "hash-1",
        };
      }
      if (sql.includes("SET state='external_created'")) {
        sagaRow = {
          ...sagaRow,
          state: "external_created",
          external_order_id: "pancake-1",
          external_status: 0,
          external_status_name: "new",
        };
      }
      return { rows: [], rowCount: 1 } as unknown as {
        rows: T[];
        rowCount: number;
      };
    },
  };

  const first = await beginPancakeOrderSaga(database, {
    organizationId: "org-1",
    idempotencyKey: "checkout-1",
    requestHash: "hash-1",
    command: { paymentMethod: "cod" },
  });
  await markPancakeOrderExternalCreated(database, {
    organizationId: "org-1",
    sagaId: first.id,
    externalOrderId: "pancake-1",
    status: 0,
    statusName: "new",
  });
  const resumed = await beginPancakeOrderSaga(database, {
    organizationId: "org-1",
    idempotencyKey: "checkout-1",
    requestHash: "hash-1",
    command: { paymentMethod: "cod" },
  });

  assert.equal(resumed.externalOrderId, "pancake-1");
  assert.equal(resumed.state, "external_created");
  assert.equal(
    queries.filter((sql) => sql.includes("INSERT INTO public.pancake_order_sagas"))
      .length,
    1,
  );

  await markPancakeOrderProjected(database, {
    organizationId: "org-1",
    sagaId: first.id,
    externalOrderId: "pancake-1",
  });
  assert.ok(queries.includes("BEGIN"));
  assert.ok(queries.includes("COMMIT"));
});

test("order saga records a failed transition in the append-only event ledger", async () => {
  const queries: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      queries.push(sql);
      return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
    },
  };

  await markPancakeOrderSagaFailed(database, {
    organizationId: "org-1",
    sagaId: "00000000-0000-4000-8000-000000000001",
    error: "provider timeout",
  });

  assert.ok(queries.some((sql) => sql.includes("SET state='failed'")));
  assert.ok(queries.some((sql) => sql.includes("'order.failed'")));
  assert.equal(queries.at(-1), "COMMIT");
});

test("order saga rejects the same key with a different request hash", async () => {
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("FROM public.pancake_order_sagas"))
        return {
          rows: [{
            id: "00000000-0000-4000-8000-000000000002",
            state: "accepted",
            external_order_id: null,
            external_status: null,
            external_status_name: null,
            request_hash: "original",
          }],
          rowCount: 1,
        } as unknown as { rows: T[]; rowCount: number };
      return { rows: [], rowCount: 0 } as unknown as {
        rows: T[];
        rowCount: number;
      };
    },
  };
  await assert.rejects(
    () =>
      beginPancakeOrderSaga(database, {
        organizationId: "org-1",
        idempotencyKey: "checkout-1",
        requestHash: "different",
        command: {},
      }),
    /pancake_order_saga_conflict/,
  );
});

test("saga outbox claims, publishes, and acknowledges events", async () => {
  const sent: unknown[] = [];
  const queries: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      queries.push(sql);
      if (sql.includes("RETURNING event.id")) {
        return {
          rows: [{
            id: "00000000-0000-4000-8000-000000000003",
            organization_id: "org-1",
            saga_id: "00000000-0000-4000-8000-000000000001",
            event_type: "order.create.requested",
            event_version: 1,
            payload: { paymentMethod: "cod" },
            attempts: 1,
          }],
          rowCount: 1,
        } as unknown as { rows: T[]; rowCount: number };
      }
      return { rows: [{ ok: 1 }], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  const queue = { async send(job: unknown) { sent.push(job); } };
  const result = await dispatchPendingPancakeOrderSagaEvents(database, queue);
  assert.deepEqual(result, { claimed: 1, published: 1, failed: 0 });
  assert.equal(sent.length, 1);
  assert.ok(queries.some((sql) => sql.includes("published_at=now()")));

  await handlePancakeOrderSagaEventJob(database, {
    name: "pancake-order-saga-event.v1",
    payload: {
      eventId: "00000000-0000-4000-8000-000000000003",
      organizationId: "org-1",
      sagaId: "00000000-0000-4000-8000-000000000001",
      eventType: "order.create.requested",
      eventVersion: 1,
    },
  });
});

test("saga event consumer rejects a misrouted tenant or event payload", async () => {
  const database = {
    async query<T extends Record<string, unknown>>() {
      return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  await assert.rejects(
    () => handlePancakeOrderSagaEventJob(database, {
      name: "pancake-order-saga-event.v1",
      payload: {
        eventId: "00000000-0000-4000-8000-000000000003",
        organizationId: "other-org",
        sagaId: "00000000-0000-4000-8000-000000000001",
        eventType: "order.create.requested",
        eventVersion: 1,
      },
    }),
    /pancake_order_saga_event_not_published/,
  );
});

test("saga event consumer records consumption without rewriting the event", async () => {
  const queries: Array<{ text: string; values: readonly unknown[] }> = [];
  const database = {
    async query<T extends Record<string, unknown>>(text: string, values: readonly unknown[] = []) {
      queries.push({ text, values });
      return { rows: text.includes("SELECT id") ? [{ id: "event-1" }] : [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  await handlePancakeOrderSagaEventJob(database, {
    name: "pancake-order-saga-event.v1",
    payload: {
      eventId: "00000000-0000-4000-8000-000000000003",
      organizationId: "org-1",
      sagaId: "00000000-0000-4000-8000-000000000001",
      eventType: "order.projected",
      eventVersion: 1,
    },
  });
  assert.ok(queries.some(({ text }) => text.includes("SET consumed_at=COALESCE(consumed_at, now())")));
});
