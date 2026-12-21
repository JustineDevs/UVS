import assert from "node:assert/strict";
import test from "node:test";
import type { WorkerDatabaseClient } from "./database.ts";
import { handleCourierTelemetryRequest } from "./courier-telemetry.ts";

test("courier telemetry rejects unsigned or incomplete ingress before querying", async () => {
  const database: WorkerDatabaseClient = { async query() { throw new Error("database must not be queried"); }, async end() {} };
  const response = await handleCourierTelemetryRequest(new Request("https://api.example/api/integrations/couriers/telemetry", { method: "POST", body: "{}" }), database, { COURIER_TELEMETRY_SECRET: "secret" });
  assert.equal(response.status, 400);
});

test("courier telemetry binds the tenant signature and shipment to the assigned courier", async () => {
  const secret = "telemetry-secret";
  const tenantKey = "preview-tenant";
  const body = JSON.stringify({
    shipment_id: "00000000-0000-4000-8000-000000000001",
    courier_id: "courier-a",
    latitude: 14.5995,
    longitude: 120.9842,
    speed_kph: 12,
    heading: 90,
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${tenantKey}.${body}`))), (value) => value.toString(16).padStart(2, "0")).join("");
  const queries: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database: WorkerDatabaseClient = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      queries.push({ sql, values });
      if (sql.includes("delivery_logistics_couriers")) return { rows: [{ id: "courier-id", slug: "courier-a" }] as T[], rowCount: 1 };
      if (sql.includes("delivery_logistics_shipments")) return { rows: [{ id: "shipment-id" }] as T[], rowCount: 1 };
      return { rows: [{ id: "telemetry-id", tenant_key: tenantKey, shipment_id: body }] as T[], rowCount: 1 };
    },
    async end() {},
  };
  const response = await handleCourierTelemetryRequest(new Request("https://api.example/api/integrations/couriers/telemetry", {
    method: "POST",
    headers: { "x-telemetry-timestamp": timestamp, "x-telemetry-signature": signature, "x-tenant-key": tenantKey, "idempotency-key": "telemetry-1", "content-type": "application/json" },
    body,
  }), database, { COURIER_TELEMETRY_SECRET: secret, DEFAULT_ORGANIZATION_ID: tenantKey });
  assert.equal(response.status, 201);
  assert.match(queries[1]?.sql ?? "", /courier_slug=\$3/);
  assert.deepEqual(queries[1]?.values, ["00000000-0000-4000-8000-000000000001", tenantKey, "courier-a"]);
});

test("courier telemetry rejects a tenant-bound signature made without the tenant", async () => {
  const response = await handleCourierTelemetryRequest(new Request("https://api.example/api/integrations/couriers/telemetry", {
    method: "POST",
    headers: { "x-telemetry-timestamp": String(Math.floor(Date.now() / 1000)), "x-telemetry-signature": "0".repeat(64), "x-tenant-key": "preview-tenant", "idempotency-key": "telemetry-1", "content-type": "application/json" },
    body: JSON.stringify({ shipment_id: "00000000-0000-4000-8000-000000000001", courier_id: "courier-a", latitude: 14, longitude: 121 }),
  }), { async query() { throw new Error("database must not be queried"); }, async end() {} }, { COURIER_TELEMETRY_SECRET: "telemetry-secret", DEFAULT_ORGANIZATION_ID: "preview-tenant" });
  assert.equal(response.status, 401);
});

test("courier telemetry rejects a correctly signed request for another tenant before querying", async () => {
  const secret = "telemetry-secret";
  const tenantKey = "other-tenant";
  const body = JSON.stringify({ shipment_id: "00000000-0000-4000-8000-000000000001", courier_id: "courier-a", latitude: 14, longitude: 121 });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${tenantKey}.${body}`))), (value) => value.toString(16).padStart(2, "0")).join("");
  const response = await handleCourierTelemetryRequest(new Request("https://api.example/api/integrations/couriers/telemetry", {
    method: "POST",
    headers: { "x-telemetry-timestamp": timestamp, "x-telemetry-signature": signature, "x-tenant-key": tenantKey, "idempotency-key": "foreign-tenant-1", "content-type": "application/json" },
    body,
  }), { async query() { throw new Error("database must not be queried"); }, async end() {} }, { COURIER_TELEMETRY_SECRET: secret, DEFAULT_ORGANIZATION_ID: "preview-tenant" });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "courier_tenant_not_allowed" });
});

test("courier telemetry is single-write under a concurrent retry storm", async () => {
  const secret = "telemetry-secret";
  const tenantKey = "preview-tenant";
  const body = JSON.stringify({
    shipment_id: "00000000-0000-4000-8000-000000000001",
    courier_id: "courier-a",
    latitude: 14.5995,
    longitude: 120.9842,
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${tenantKey}.${body}`))), (value) => value.toString(16).padStart(2, "0")).join("");
  let inserted = false;
  const database: WorkerDatabaseClient = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("delivery_logistics_couriers")) return { rows: [{ id: "courier-id", slug: "courier-a" }] as T[], rowCount: 1 };
      if (sql.includes("delivery_logistics_shipments")) return { rows: [{ id: "shipment-id" }] as T[], rowCount: 1 };
      if (inserted) return { rows: [] as T[], rowCount: 0 };
      inserted = true;
      return { rows: [{ id: "telemetry-id" }] as T[], rowCount: 1 };
    },
    async end() {},
  };
  const responses = await Promise.all(Array.from({ length: 1_000 }, () => handleCourierTelemetryRequest(new Request("https://api.example/api/integrations/couriers/telemetry", {
    method: "POST",
    headers: { "x-telemetry-timestamp": timestamp, "x-telemetry-signature": signature, "x-tenant-key": tenantKey, "idempotency-key": "telemetry-storm-1", "content-type": "application/json" },
    body,
  }), database, { COURIER_TELEMETRY_SECRET: secret, DEFAULT_ORGANIZATION_ID: tenantKey })));
  assert.equal(responses.filter((response) => response.status === 201).length, 1);
  assert.equal(responses.filter((response) => response.status === 409).length, 999);
});
