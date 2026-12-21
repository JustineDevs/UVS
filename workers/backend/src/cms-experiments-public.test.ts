import assert from "node:assert/strict";
import test from "node:test";
import { handleCmsExperimentsPublicRequest } from "./cms-experiments-public.ts";
import type { WorkerDatabaseClient } from "./database.ts";

test("public CMS experiments are active, tenant-scoped, and bounded", async () => {
  const queries: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database: WorkerDatabaseClient = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      queries.push({ sql, values });
      return { rows: [{
        experiment_key: "hero-test",
        name: "Hero test",
        variants: [{ id: "a", label: "A", weight: 50 }],
        starts_at: null,
        ends_at: null,
        traffic_cap_pct: 50,
        target_page_slug: "about",
        target_component_key: "hero",
      }] as T[], rowCount: 1 };
    },
    async end() {},
  };
  const response = await handleCmsExperimentsPublicRequest(
    new Request("https://worker.test/store/experiments"),
    database,
    "org-1",
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    experiments: [{
      experiment_key: "hero-test",
      name: "Hero test",
      variants: [{ id: "a", label: "A", weight: 50 }],
      active: true,
      starts_at: null,
      ends_at: null,
      traffic_cap_pct: 50,
      target_page_slug: "about",
      target_component_key: "hero",
    }],
  });
  assert.deepEqual(queries[0]?.values, ["org-1"]);
  assert.match(queries[0]?.sql ?? "", /organization_id=\$1/);
  assert.match(queries[0]?.sql ?? "", /LIMIT 100/);
});

test("public CMS experiments reject missing tenant configuration", async () => {
  const response = await handleCmsExperimentsPublicRequest(
    new Request("https://worker.test/store/experiments"),
    { query: async () => ({ rows: [], rowCount: 0 }), end: async () => {} },
    undefined,
  );
  assert.equal(response.status, 503);
});
