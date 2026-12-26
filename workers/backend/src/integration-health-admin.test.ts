import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { handleAdminIntegrationHealthRequest } from "./integration-health-admin.ts";
import type { WorkerDatabaseClient } from "./database.ts";

function token(): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({ sub: "staff_1", role: "admin", organization_id: "org_1", exp: Math.floor(Date.now() / 1000) + 300 });
  return `${header}.${payload}.${createHmac("sha256", "admin-secret").update(`${header}.${payload}`).digest("base64url")}`;
}

test("integration health reports the latest Pancake and HitPay webhook state", async () => {
  const database: WorkerDatabaseClient = {
    async query<T extends Record<string, unknown>>(text: string, values: readonly unknown[] = []) {
      if (text.includes("SELECT $1::text AS organization_id")) return { rows: [{ organization_id: "org_1" }], rowCount: 1 } as { rows: T[]; rowCount: number };
      assert.match(text, /FROM public\.payment_webhook_events/);
      assert.deepEqual(values, ["org_1"]);
      return {
        rows: [
          { provider: "pancake", last_webhook_at: "2026-12-18T01:00:00.000Z", webhook_status: "processed" },
          { provider: "hitpay", last_webhook_at: "2026-12-18T01:05:00.000Z", webhook_status: "failed" },
        ],
        rowCount: 2,
      } as { rows: T[]; rowCount: number };
    },
    async end() {},
  };

  const response = await handleAdminIntegrationHealthRequest(
    new Request("https://api.test/api/admin/integrations/health", { headers: { Authorization: `Bearer ${token()}` } }),
    database,
    { CMS_ADMIN_JWT_SECRET: "admin-secret", PANCAKE_POS_API_KEY: "pancake-key", HITPAY_API_KEY: "hitpay-key", HITPAY_SALT: "hitpay-salt" },
  );
  assert.equal(response.status, 200);
  const body = await response.json() as { entries: Array<{ provider: string; lastWebhookAt: string | null; webhookStatus: string; envPresent: boolean }> };
  assert.deepEqual(body.entries, [
    { provider: "pancake_pos", status: "healthy", sdkVersion: "Pancake POS Open API (server-side REST)", lastWebhookAt: "2026-12-18T01:00:00.000Z", webhookStatus: "healthy", envPresent: true, note: "Pancake POS API credentials are present for this Worker process." },
    { provider: "hitpay", status: "degraded", sdkVersion: "HitPay Payment Request API (server-side REST)", lastWebhookAt: "2026-12-18T01:05:00.000Z", webhookStatus: "failing", envPresent: true, note: "HitPay credentials are present, but the latest webhook failed; reconciliation requires attention." },
  ]);
});

test("integration health keeps a configured provider healthy when no callback has failed", async () => {
  const database: WorkerDatabaseClient = {
    async query<T extends Record<string, unknown>>(text: string) {
      if (text.includes("SELECT $1::text AS organization_id")) return { rows: [{ organization_id: "org_1" }], rowCount: 1 } as { rows: T[]; rowCount: number };
      return { rows: [], rowCount: 0 } as { rows: T[]; rowCount: number };
    },
    async end() {},
  };
  const response = await handleAdminIntegrationHealthRequest(
    new Request("https://api.test/api/admin/integrations/health", { headers: { Authorization: `Bearer ${token()}` } }),
    database,
    { CMS_ADMIN_JWT_SECRET: "admin-secret", PANCAKE_POS_API_KEY: "pancake-key", HITPAY_API_KEY: "hitpay-key", HITPAY_SALT: "hitpay-salt" },
  );
  const body = await response.json() as { entries: Array<{ provider: string; status: string; webhookStatus: string }> };
  assert.deepEqual(body.entries.map(({ provider, status, webhookStatus }) => ({ provider, status, webhookStatus })), [
    { provider: "pancake_pos", status: "healthy", webhookStatus: "unknown" },
    { provider: "hitpay", status: "healthy", webhookStatus: "unknown" },
  ]);
});

test("integration health rejects unauthenticated requests without querying the database", async () => {
  const database: WorkerDatabaseClient = { async query() { throw new Error("database_should_not_be_called"); }, async end() {} };
  const response = await handleAdminIntegrationHealthRequest(new Request("https://api.test/api/admin/integrations/health"), database, { CMS_ADMIN_JWT_SECRET: "admin-secret" });
  assert.equal(response.status, 401);
});
