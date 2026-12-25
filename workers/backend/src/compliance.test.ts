import test from "node:test";
import assert from "node:assert/strict";
import { handleComplianceRequest } from "./compliance.ts";
import type { WorkerDatabaseClient } from "./database.ts";

type Call = { role: "app"; text: string; values: readonly unknown[] };

function fakeDatabases(calls: Call[]) {
  const make = (role: "app"): WorkerDatabaseClient => ({
    async query<T extends Record<string, unknown>>(text: string, values: readonly unknown[] = []) {
      calls.push({ role, text, values });
      if (role === "app" && text.includes("FROM public.users")) {
        return { rows: [{ value: { id: "user_1", email: "buyer@example.com" } }] as T[], rowCount: 1 };
      }
      if (role === "app" && text.includes("pancake_order_read_projection") && text.includes("row_to_json")) {
        return {
          rows: [{ value: { id: "order_1", external_order_id: "pancake_1", items: [{ sku: "SKU-1", quantity: 1 }] } }] as T[],
          rowCount: 1,
        };
      }
      if (role === "app" && text.includes("jsonb_array_elements")) {
        return { rows: [{ value: { city: "Cavite" } }] as T[], rowCount: 1 };
      }
      if (role === "app" && text.includes("storefront_customer_profiles")) {
        return { rows: [{ value: { email: "buyer@example.com", webcake_customer_id: "cus_1" } }] as T[], rowCount: 1 };
      }
      if (role === "app" && text.includes("payment_attempts") && text.includes("row_to_json")) {
        return { rows: [{ value: { id: "payment_1", status: "pending" } }] as T[], rowCount: 1 };
      }
      if (text.startsWith("SELECT") && text.includes("row_to_json")) {
        return { rows: [] as T[], rowCount: 0 };
      }
      return { rows: [] as T[], rowCount: 1 };
    },
    async end() {},
  });
  return (role: "app") => make(role);
}

test("compliance rejects requests without the internal API key", async () => {
  const response = await handleComplianceRequest(
    new Request("https://api.example.com/compliance/export?email=buyer%40example.com"),
    { INTERNAL_API_KEY: "secret", databaseFactory: () => { throw new Error("database must not be opened"); } },
  );
  assert.equal(response.status, 401);
});

test("compliance rejects a bearer token when the internal contract is required", async () => {
  const response = await handleComplianceRequest(
    new Request("https://api.example.com/compliance/export?email=buyer%40example.com", {
      headers: { Authorization: "Bearer secret" },
    }),
    { INTERNAL_API_KEY: "secret", databaseFactory: () => { throw new Error("database must not be opened"); } },
  );
  assert.equal(response.status, 401);
});

test("compliance export aggregates UVS records with parameterized email", async () => {
  const calls: Call[] = [];
  const response = await handleComplianceRequest(
    new Request("https://api.example.com/compliance/export?email=Buyer%40Example.com" , {
      headers: { "X-Internal-API-Key": "secret" },
    }),
    { INTERNAL_API_KEY: "secret", databaseFactory: fakeDatabases(calls) },
  );
  assert.equal(response.status, 200);
  const body = await response.json() as { email: string; app: Record<string, unknown[]>; limits: { orders: number } };
  assert.equal(body.email, "buyer@example.com");
  assert.equal(body.app.users.length, 1);
  assert.equal(body.app.orders.length, 1);
  assert.deepEqual(body.app.order_items, [{ sku: "SKU-1", quantity: 1 }]);
  assert.deepEqual(body.app.addresses, [{ city: "Cavite" }]);
  assert.equal(body.app.payments.length, 1);
  assert.equal(body.limits.orders, 500);
  assert.ok(calls.every((call) => !call.text.includes("buyer@example.com")));
  assert.ok(calls.some((call) => call.role === "app" && call.values.includes("buyer@example.com")));
});

test("compliance export starts all independent data reads before waiting", async () => {
  let readCount = 0;
  let releaseReads!: () => void;
  const readsReleased = new Promise<void>((resolve) => {
    releaseReads = resolve;
  });

  const responsePromise = handleComplianceRequest(
    new Request("https://api.example.com/compliance/export?email=buyer%40example.com", {
      headers: { "X-Internal-API-Key": "secret" },
    }),
    {
      INTERNAL_API_KEY: "secret",
      databaseFactory: () => ({
        async query<T extends Record<string, unknown>>(text: string) {
          if (text.startsWith("INSERT INTO public.compliance_requests")) {
            return { rows: [], rowCount: 1 } as T & { rows: T[]; rowCount: number };
          }
          readCount += 1;
          await readsReleased;
          if (text.includes("FROM public.users")) {
            return { rows: [{ value: { email: "buyer@example.com" } }], rowCount: 1 } as T & { rows: T[]; rowCount: number };
          }
          return { rows: [], rowCount: 0 } as T & { rows: T[]; rowCount: number };
        },
        async end() {},
      }),
    },
  );

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(readCount, 10);
  releaseReads();
  assert.equal((await responsePromise).status, 200);
});

test("erasure uses one UVS transaction", async () => {
  const calls: Call[] = [];
  const response = await handleComplianceRequest(
    new Request("https://api.example.com/compliance/erasure", {
      method: "POST",
      headers: { "X-Internal-API-Key": "secret", "Content-Type": "application/json" },
      body: JSON.stringify({ email: "buyer@example.com" }),
    }),
    { INTERNAL_API_KEY: "secret", databaseFactory: fakeDatabases(calls) },
  );
  assert.equal(response.status, 200);
  const body = await response.json() as { ok: boolean };
  assert.equal(body.ok, true);
  assert.ok(calls.some((call) => call.text === "BEGIN" && call.role === "app"));
  assert.ok(calls.some((call) => call.text.includes("pancake_order_read_projection") && call.text.startsWith("UPDATE")));
  assert.ok(calls.some((call) => call.text.includes("payment_attempts") && call.values.includes("buyer@example.com")));
});

test("retention rejects unsafe windows before opening the database", async () => {
  const response = await handleComplianceRequest(
    new Request("https://api.example.com/compliance/retention/anonymize-addresses", {
      method: "POST",
      headers: { "X-Internal-API-Key": "secret", "Content-Type": "application/json" },
      body: JSON.stringify({ days: 0 }),
    }),
    { INTERNAL_API_KEY: "secret", databaseFactory: () => { throw new Error("database must not be opened"); } },
  );
  assert.equal(response.status, 400);
});
