import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { handleAdminSegmentsRequest } from "./segments-admin.ts";

function token(): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({ sub: "staff-1", org_id: "org-1", role: "admin", permissions: ["campaigns:read"], exp: Math.floor(Date.now() / 1000) + 300 });
  return `${header}.${payload}.${createHmac("sha256", "secret").update(`${header}.${payload}`).digest("base64url")}`;
}

test("segment reads are tenant-scoped and return campaign-ready counts", async () => {
  let statement = "";
  const database = { query: async <T extends Record<string, unknown>>(text: string) => { statement = text; return { rows: [{ id: "segment-1", name: "VIP", member_count: 3 }], rowCount: 1 } as { rows: T[]; rowCount: number }; }, end: async () => undefined };
  const response = await handleAdminSegmentsRequest(new Request("https://api.test/api/admin/segments", { headers: { Authorization: `Bearer ${token()}` } }), database, { CMS_ADMIN_JWT_SECRET: "secret" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { data: [{ id: "segment-1", name: "VIP", member_count: 3 }] });
  assert.match(statement, /segment\.organization_id=\$1/);
});
