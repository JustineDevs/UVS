import assert from "node:assert/strict";
import test from "node:test";
import { handlePaymentLedgerEventJob } from "./payment-outbox.ts";

test("queues COD return-to-origin inspection exactly once", async () => {
  const statements: string[] = [];
  const values: unknown[][] = [];
  await handlePaymentLedgerEventJob(
    {
      async query(sql, queryValues) {
        statements.push(sql);
        values.push([...(queryValues ?? [])]);
        return { rows: [], rowCount: 1 };
      },
    },
    {
      name: "payment-ledger-event.v1",
      payload: {
        eventId: "event-1",
        aggregateType: "cod_order",
        aggregateId: "order-1",
        eventType: "cod.rto.requested",
        payload: { order_id: "order-1", delivery_event_id: "delivery-1", requires_inspection: true },
      },
    },
  );
  assert.equal(statements.length, 1);
  assert.equal(values[0]?.[2], "fulfillment.cod_rto_inspection");
});

test("queues provider restock only after an approved COD inspection", async () => {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const app = {
    async query<T extends Record<string, unknown>>(sql: string, queryValues?: readonly unknown[]) {
      statements.push(sql);
      values.push([...(queryValues ?? [])]);
      return { rows: [], rowCount: 0 } as { rows: T[]; rowCount: number };
    },
  };
  await handlePaymentLedgerEventJob(app, {
    name: "payment-ledger-event.v1",
    payload: {
      eventId: "outbox-2",
      aggregateType: "cod_order",
      aggregateId: "order-1",
      eventType: "cod.rto.restock.requested",
      payload: {
        order_id: "order-1",
        delivery_event_id: "delivery-1",
        inspection_id: "inspection-1",
      },
    },
  });
  assert.equal(values[0]?.[2], "fulfillment.cod_rto_restock");
  assert.match(statements[0], /inspection_id/);
});
