import assert from "node:assert/strict";
import test from "node:test";
import type { WorkerDatabaseClient } from "./database.ts";
import { getCategoryContent, handleCategoryRequest, listCategoryContent } from "./category.ts";

test("category content is tenant and locale scoped", async () => {
  const database: WorkerDatabaseClient = { async query<T extends Record<string, unknown> = Record<string, unknown>>(_text: string, values: readonly unknown[] = []) { assert.deepEqual(values, ["org_1", "guitars", "en"]); return { rows: [{ id: "c1", collection_id: null, collection_handle: "guitars", locale: "en", intro_html: "<p>Guitars</p>", banner_url: null, banner_alt: null, blocks: [], updated_at: "" }] as unknown as T[], rowCount: 1 }; }, async end() {} };
  assert.equal((await getCategoryContent(database, "guitars", "en", "org_1"))?.collection_handle, "guitars");
});

test("category content list is tenant and locale scoped and bounded", async () => {
  const database: WorkerDatabaseClient = { async query<T extends Record<string, unknown> = Record<string, unknown>>(text: string, values: readonly unknown[] = []) { assert.match(text, /LIMIT 500/); assert.deepEqual(values, ["org_1", "en"]); return { rows: [{ collection_handle: "guitars", locale: "en" }] as unknown as T[], rowCount: 1 }; }, async end() {} };
  assert.equal((await listCategoryContent(database, "en", "org_1"))[0]?.collection_handle, "guitars");
});

test("missing public category content uses a short negative cache", async () => {
  const database: WorkerDatabaseClient = { async query<T extends Record<string, unknown> = Record<string, unknown>>() { return { rows: [] as T[], rowCount: 0 }; }, async end() {} };
  const response = await handleCategoryRequest(new Request("https://api.example/store/categories/missing?locale=en"), database, "org_1", "missing");
  assert.equal(response.status, 404);
  assert.match(response.headers.get("Cache-Control") ?? "", /s-maxage=10/);
});
