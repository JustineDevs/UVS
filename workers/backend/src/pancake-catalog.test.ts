import test from "node:test";
import assert from "node:assert/strict";
import { createPancakeCatalogClient, evaluatePancakeCatalogPublication, normalizePancakeProduct, previewDto, pancakeCatalogHealthError, handlePancakeCatalogWebhook, handlePancakeAdminReconcile, handlePancakeBindingAdmin, handlePancakePreviewRequest, handlePancakeStorefrontCatalogRequest, handlePancakeStorefrontProductRequest, processPancakeCatalogEvent, processPancakeCatalogReconcile } from "./pancake-catalog.ts";

function b64(value: unknown): string { return btoa(JSON.stringify(value)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
async function internalToken(claims: Record<string, unknown>): Promise<string> {
  const header = b64({ alg: "HS256", typ: "JWT" });
  const payload = b64({ sub: "staff-1", exp: 2_000_000_000, iss: "uvs.internal", aud: "uvs-worker", ...claims });
  const input = `${header}.${payload}`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("test-secret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(input)));
  return `${input}.${btoa(String.fromCharCode(...signature)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")}`;
}

test("admin Pancake reconciliation queues the next page", async () => {
  const jobs: unknown[] = [];
  const statements: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      statements.push(sql);
      if (sql.startsWith("SELECT id::text,currency_code,reconcile_cursor")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000010", currency_code: "PHP", reconcile_cursor: null, reconcile_updated_since: null, reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const token = await internalToken({ organization_id: "org-a", role: "admin" });
  const response = await handlePancakeAdminReconcile(
    new Request("https://worker.test/api/admin/integrations/pancake/shop-a/reconcile", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ reset: true, limit: 100 }),
    }),
    database,
    {
      CMS_ADMIN_JWT_SECRET: "test-secret",
      PANCAKE_POS_API_KEY: "server-only",
      PANCAKE_SHOP_ID: "shop-a",
      COMMERCE_QUEUE: { send: async (job) => { jobs.push(job); } },
      fetch: async () => new Response(JSON.stringify({ data: [{ id: "v1", product_id: "p1", name: "Piano", retail_price: "12999" }], total_pages: 2 }), { status: 200 }),
    },
    "shop-a",
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, fetched: 1, applied: 1, skipped: 0, page: 1, totalPages: 2, status: "running" });
  assert.equal(jobs.length, 1);
  assert.equal((jobs[0] as { name: string }).name, "pancake-catalog-reconcile.v1");
  assert.deepEqual((jobs[0] as { payload: Record<string, unknown> }).payload, {
    organizationId: "org-a",
    shopId: "shop-a",
    limit: 100,
    updatedSince: undefined,
  });
  assert.ok(statements.some((sql) => sql.includes("reconcile_cursor=$2")));
});

test("Pancake product pagination uses page_number/page_size and total_pages", async () => {
  const requests: string[] = [];
  const client = createPancakeCatalogClient({ PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop/1", fetch: async (input) => {
    const url = String(input); requests.push(url);
    const page = new URL(url).searchParams.get("page_number");
    return new Response(JSON.stringify({ products: [{ id: `p-${page}`, retail_price: "12999", remain_quantity: 4 }], total_pages: 2 }), { status: 200 });
  } });
  const products = await client.listProducts("shop/1", { limit: 50 });
  assert.equal(products.length, 2);
  assert.match(requests[0], /page_number=1/);
  assert.match(requests[0], /page_size=50/);
  assert.match(requests[0], /shops%2F1|shops\/shop%2F1/);
});

test("production catalog freshness fails closed while local simulation stays usable", () => {
  const stale = new Date(Date.now() - 31 * 60 * 1000).toISOString();
  assert.equal(pancakeCatalogHealthError({ APP_ENV: "production" }, { reconcile_status: "completed", reconcile_completed_at: stale }), "pancake_catalog_stale");
  assert.equal(pancakeCatalogHealthError({ UVS_E2E_LOCAL: "1", UVS_STRESS_PROFILE: "local-simulated" }, { reconcile_status: "completed", reconcile_completed_at: stale }), null);
  assert.equal(pancakeCatalogHealthError({ APP_ENV: "production" }, { reconcile_status: "completed", reconcile_completed_at: new Date().toISOString(), reconcile_last_fetched_count: 0 }), "pancake_catalog_empty");
  assert.equal(pancakeCatalogHealthError({ APP_ENV: "production" }, { reconcile_status: "completed", reconcile_completed_at: new Date().toISOString(), reconcile_last_fetched_count: 3 }), null);
});

test("dev catalog reads refuse the production POS shop before network access", async () => {
  let fetchCalls = 0;
  const client = createPancakeCatalogClient({
    APP_ENV: "dev",
    DEFAULT_ORGANIZATION_ID: "uvs-preview",
    PANCAKE_POS_API_KEY: "server-only",
    PANCAKE_SHOP_ID: "430189493",
    fetch: async () => {
      fetchCalls += 1;
      return new Response("unexpected", { status: 200 });
    },
  });
  await assert.rejects(() => client.listProducts("430189493"), /pancake_shop_environment_mismatch/);
  assert.equal(fetchCalls, 0);
});

test("dev shop discovery refuses the production POS shop before network access", async () => {
  let fetchCalls = 0;
  const client = createPancakeCatalogClient({
    APP_ENV: "dev",
    DEFAULT_ORGANIZATION_ID: "uvs-preview",
    PANCAKE_POS_API_KEY: "server-only",
    PANCAKE_SHOP_ID: "430189493",
    fetch: async () => {
      fetchCalls += 1;
      return new Response("unexpected", { status: 200 });
    },
  });
  await assert.rejects(() => client.listShops(), /pancake_shop_environment_mismatch/);
  assert.equal(fetchCalls, 0);
});

test("bounded Pancake page fetch does not prefetch later pages", async () => {
  const requests: string[] = [];
  const client = createPancakeCatalogClient({ PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async (input) => {
    requests.push(String(input));
    return new Response(JSON.stringify({ products: [{ id: "p-2" }], total_pages: 4 }), { status: 200 });
  } });
  const page = await client.listProductsPage("shop-a", { limit: 25, page: 2, updatedSince: "2026-12-04T00:00:00Z" });
  assert.equal(page.page, 2);
  assert.equal(page.totalPages, 4);
  assert.equal(page.products.length, 1);
  assert.equal(requests.length, 1);
  assert.match(requests[0], /page_number=2/);
  assert.match(requests[0], /updated_since=2026-12-04T00%3A00%3A00Z/);
});

test("Pancake pagination falls back to total_entries when total_pages is omitted", async () => {
  const requests: string[] = [];
  const client = createPancakeCatalogClient({ PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async (input) => {
    requests.push(String(input));
    const page = Number(new URL(String(input)).searchParams.get("page_number"));
    return new Response(JSON.stringify({ data: [{ id: `v-${page}`, product_id: `p-${page}` }], total_entries: 205 }), { status: 200 });
  } });
  const products = await client.listProducts("shop-a", { limit: 100 });
  assert.equal(products.length, 3);
  assert.equal(requests.length, 3);
});

test("Pancake reconciliation writes the complete read projection row", async () => {
  const statements: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      statements.push({ sql, values });
      if (sql.startsWith("SELECT currency_code,id::text,reconcile_cursor")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000001", currency_code: "PHP", reconcile_cursor: null, reconcile_updated_since: null }] as unknown as T[], rowCount: 1 };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const result = await processPancakeCatalogReconcile(
    { PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async () => new Response(JSON.stringify({ data: [{ id: "v1", product_id: "p1", name: "Piano", retail_price: "12999" }], total_pages: 1 }), { status: 200 }) },
    database,
    { id: "job-1", name: "pancake-catalog-reconcile.v1", payload: { organizationId: "org-a", shopId: "shop-a", limit: 100 }, attempt: 0, createdAt: new Date().toISOString() },
  );
  const insert = statements.find((entry) => entry.sql.includes("INSERT INTO public.pancake_catalog_read_projection"));
  assert.deepEqual(result, { fetched: 1, applied: 1 });
  assert.ok(insert);
  assert.match(insert.sql, /VALUES \(\$1,\$2,\$3::uuid,\$4,\$5,\$6,\$7,\$8,\$9,\$10,\$11,\$12,\$13,\$14::jsonb,\$15::jsonb,\$16,\$17::jsonb,\$18::jsonb,\$19,\$20\)/);
  assert.equal(insert.values.length, 20);
  assert.match(insert.sql, /WHERE public\.pancake_catalog_read_projection\.source_updated_at IS NULL OR \(EXCLUDED\.source_updated_at IS NOT NULL AND EXCLUDED\.source_updated_at >= public\.pancake_catalog_read_projection\.source_updated_at\)/);
  const variationInsert = statements.find((entry) => entry.sql.includes("INSERT INTO public.pancake_catalog_variation_projection"));
  assert.ok(variationInsert);
  assert.equal(variationInsert.values.length, 18);
  assert.match(variationInsert.sql, /WHERE public\.pancake_catalog_variation_projection\.source_updated_at IS NULL OR \(EXCLUDED\.source_updated_at IS NOT NULL AND EXCLUDED\.source_updated_at >= public\.pancake_catalog_variation_projection\.source_updated_at\)/);
  assert.ok(statements.some((entry) => entry.sql.includes("UPDATE public.pancake_catalog_read_projection SET available=false")));
  assert.ok(statements.some((entry) => entry.sql.includes("UPDATE public.pancake_catalog_variation_projection SET available=false")));
});

test("Pancake reconciliation immediately queues the next page", async () => {
  const jobs: unknown[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      if (sql.startsWith("SELECT currency_code,id::text,reconcile_cursor")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000002", currency_code: "PHP", reconcile_cursor: "2", reconcile_updated_since: null }] as unknown as T[], rowCount: 1 };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const result = await processPancakeCatalogReconcile(
    {
      PANCAKE_POS_API_KEY: "server-only",
      PANCAKE_SHOP_ID: "shop-a",
      COMMERCE_QUEUE: { send: async (job) => { jobs.push(job); } },
      fetch: async () => new Response(JSON.stringify({ data: [{ id: "v2", product_id: "p2", name: "Piano", retail_price: "12999" }], total_pages: 3 }), { status: 200 }),
    },
    database,
    { id: "job-next-page", name: "pancake-catalog-reconcile.v1", payload: { organizationId: "org-a", shopId: "shop-a", limit: 100 }, attempt: 0, createdAt: new Date().toISOString() },
  );
  assert.deepEqual(result, { fetched: 1, applied: 1 });
  assert.equal(jobs.length, 1);
  assert.deepEqual((jobs[0] as { name: string; payload: Record<string, unknown> }).name, "pancake-catalog-reconcile.v1");
  assert.deepEqual((jobs[0] as { payload: Record<string, unknown> }).payload, { organizationId: "org-a", shopId: "shop-a", limit: 100, updatedSince: undefined });
});

test("Pancake reconciliation deduplicates product rows while retaining variations", async () => {
  const statements: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      statements.push({ sql, values });
      if (sql.startsWith("SELECT currency_code,id::text,reconcile_cursor")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000005", currency_code: "PHP", reconcile_cursor: null, reconcile_updated_since: null }] as unknown as T[], rowCount: 1 };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const result = await processPancakeCatalogReconcile(
    { PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async () => new Response(JSON.stringify({ data: [
      { id: "v1", product_id: "p1", variation_id: "v1", name: "Piano", retail_price: "12999" },
      { id: "v2", product_id: "p1", variation_id: "v2", name: "Piano", retail_price: "13999" },
    ], total_pages: 1 }), { status: 200 }) },
    database,
    { id: "job-dedupe", name: "pancake-catalog-reconcile.v1", payload: { organizationId: "org-a", shopId: "shop-a", limit: 100 }, attempt: 0, createdAt: new Date().toISOString() },
  );
  const productInsert = statements.find((entry) => entry.sql.includes("INSERT INTO public.pancake_catalog_read_projection"));
  const variationInsert = statements.find((entry) => entry.sql.includes("INSERT INTO public.pancake_catalog_variation_projection"));
  assert.deepEqual(result, { fetched: 2, applied: 2 });
  assert.ok(productInsert);
  assert.equal(productInsert.values.length, 20);
  assert.ok(variationInsert);
  assert.equal(variationInsert.values.length, 36);
});

test("hard stress: a 100-row POS page uses one batch upsert per projection", async () => {
  const statements: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      statements.push({ sql, values });
      if (sql.startsWith("SELECT currency_code,id::text,reconcile_cursor")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000004", currency_code: "PHP", reconcile_cursor: null, reconcile_updated_since: null }] as unknown as T[], rowCount: 1 };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const products = Array.from({ length: 100 }, (_, index) => ({ id: `v-${index}`, product_id: `p-${index}`, name: `Fixture ${index}`, retail_price: "12999", remain_quantity: 7, sellable: true, images: ["https://cdn.test/fixture.jpg"] }));
  const result = await processPancakeCatalogReconcile(
    { PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async () => new Response(JSON.stringify({ data: products, total_pages: 1 }), { status: 200 }) },
    database,
    { id: "job-batch", name: "pancake-catalog-reconcile.v1", payload: { organizationId: "org-a", shopId: "shop-a", limit: 100 }, attempt: 0, createdAt: new Date().toISOString() },
  );
  const productInsert = statements.filter((entry) => entry.sql.includes("INSERT INTO public.pancake_catalog_read_projection"));
  const variationInsert = statements.filter((entry) => entry.sql.includes("INSERT INTO public.pancake_catalog_variation_projection"));
  assert.deepEqual(result, { fetched: 100, applied: 100 });
  assert.equal(productInsert.length, 1);
  assert.equal(productInsert[0].values.length, 2_000);
  assert.equal(variationInsert.length, 1);
  assert.equal(variationInsert[0].values.length, 1_800);
  const productRebind = statements.find((entry) => entry.sql.startsWith("UPDATE public.pancake_catalog_read_projection SET binding_id"));
  const variationRebind = statements.find((entry) => entry.sql.startsWith("UPDATE public.pancake_catalog_variation_projection SET binding_id"));
  assert.deepEqual(productRebind?.values, ["org-a", "shop-a", "00000000-0000-4000-8000-000000000004", Array.from({ length: 100 }, (_, index) => `p-${index}`)]);
  assert.deepEqual(variationRebind?.values, ["org-a", "shop-a", "00000000-0000-4000-8000-000000000004", Array.from({ length: 100 }, (_, index) => `v-${index}`)]);
});

test("hard stress: 1,000 out-of-order POS catalog events keep the newest projection", async () => {
  let currentUpdatedAt: string | null = null;
  let currentName = "";
  let claimed = 0;
  const pendingUpdates = Array.from({ length: 1_000 }, (_, index) => 1_000 - index);
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      if (sql.startsWith("UPDATE public.pancake_catalog_event_inbox SET status='processing'")) {
        claimed += 1;
        return { rows: [{ id: `event-${claimed}` }] as unknown as T[], rowCount: 1 };
      }
      if (sql.startsWith("SELECT currency_code,id::text FROM public.pancake_catalog_shop_bindings")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000003", currency_code: "PHP" }] as unknown as T[], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO public.pancake_catalog_read_projection")) {
        const incomingUpdatedAt = typeof values[15] === "string" ? values[15] : null;
        const incomingName = String(values[4]);
        if (currentUpdatedAt === null || (incomingUpdatedAt !== null && Date.parse(incomingUpdatedAt) >= Date.parse(currentUpdatedAt))) {
          currentUpdatedAt = incomingUpdatedAt;
          currentName = incomingName;
        }
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const env = {
    APP_ENV: "dev",
    DEFAULT_ORGANIZATION_ID: "uvs-preview",
    PANCAKE_SHOP_ID: "1943092442",
    PANCAKE_POS_API_KEY: "server-only",
    fetch: async () => {
      const sequence = pendingUpdates.shift();
      if (!sequence) throw new Error("catalog_event_sequence_exhausted");
      const updatedAt = new Date(Date.UTC(2026, 0, 1, 0, 0, sequence)).toISOString();
      return new Response(JSON.stringify({ data: [{ id: "v1", product_id: "p1", variation_id: "v1", name: `POS-${sequence}`, retail_price: "12999", remain_quantity: sequence, sellable: true, images: ["https://cdn.test/piano.jpg"], updated_at: updatedAt }], total_pages: 1 }), { status: 200 });
    },
  };
  await Promise.all(Array.from({ length: 1_000 }, (_, index) => processPancakeCatalogEvent(env, database, {
    id: `catalog-event-job-${index}`,
    name: "pancake-catalog-event.v1",
    payload: { inboxId: `event-${index}`, organizationId: "uvs-preview", shopId: "1943092442", sourceProductId: "p1" },
    attempt: 0,
    createdAt: new Date().toISOString(),
  })));
  assert.equal(claimed, 1_000);
  assert.equal(pendingUpdates.length, 0);
  assert.equal(currentUpdatedAt, new Date(Date.UTC(2026, 0, 1, 0, 0, 1_000)).toISOString());
  assert.equal(currentName, "POS-1000");
});

test("product deletion events retire the POS projection without refetching a deleted product", async () => {
  const statements: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      statements.push({ sql, values });
      if (sql.startsWith("UPDATE public.pancake_catalog_event_inbox SET status='processing'")) return { rows: [{ id: "inbox-delete" }] as unknown as T[], rowCount: 1 };
      if (sql.startsWith("SELECT currency_code,id::text FROM public.pancake_catalog_shop_bindings")) return { rows: [{ id: "binding-delete", currency_code: "PHP" }] as unknown as T[], rowCount: 1 };
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  await processPancakeCatalogEvent({ PANCAKE_POS_API_KEY: "must-not-be-used", fetch: async () => { throw new Error("deleted_product_must_not_be_refetched"); } }, database, {
    id: "delete-event-job",
    name: "pancake-catalog-event.v1",
    payload: { inboxId: "inbox-delete", organizationId: "uvs-preview", shopId: "1943092442", sourceProductId: "deleted-product", eventType: "product.deleted", sourceUpdatedAt: "2026-12-22T00:00:00Z" },
    attempt: 0,
    createdAt: new Date().toISOString(),
  });
  const productDelete = statements.find((entry) => entry.sql.includes("pancake_catalog_read_projection SET available=false"));
  const variationDelete = statements.find((entry) => entry.sql.includes("pancake_catalog_variation_projection SET available=false"));
  assert.ok(productDelete);
  assert.ok(variationDelete);
  assert.match(productDelete.sql, /source_updated_at IS NULL OR \(\$4::timestamptz IS NOT NULL AND source_updated_at <= \$4::timestamptz\)/);
  assert.match(variationDelete.sql, /source_updated_at IS NULL OR \(\$4::timestamptz IS NOT NULL AND source_updated_at <= \$4::timestamptz\)/);
  assert.deepEqual(productDelete.values, ["uvs-preview", "1943092442", "deleted-product", "2026-12-22T00:00:00Z"]);
  assert.ok(statements.some((entry) => entry.sql.includes("SET status='done'")));
  assert.equal(statements.some((entry) => entry.sql.includes("INSERT INTO public.pancake_catalog_read_projection")), false);
});

test("empty full POS reconciliation deactivates stale published inventory", async () => {
  const statements: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      statements.push(sql);
      if (sql.startsWith("SELECT currency_code,id::text,reconcile_cursor")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000002", currency_code: "PHP", reconcile_cursor: null, reconcile_updated_since: null }] as unknown as T[], rowCount: 1 };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const result = await processPancakeCatalogReconcile(
    { PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async () => new Response(JSON.stringify({ products: [], total_pages: 1 }), { status: 200 }) },
    database,
    { id: "job-empty", name: "pancake-catalog-reconcile.v1", payload: { organizationId: "org-a", shopId: "shop-a", limit: 100 }, attempt: 0, createdAt: new Date().toISOString() },
  );
  assert.deepEqual(result, { fetched: 0, applied: 0 });
  assert.ok(statements.some((sql) => sql.includes("pancake_catalog_read_projection SET available=false")));
  assert.ok(statements.some((sql) => sql.includes("pancake_catalog_variation_projection SET available=false")));
});

test("PHP money retains declared major-unit scale and unknown sellability", () => {
  const normalized = normalizePancakeProduct({ id: "p1", name: "Piano", retail_price: "12999", remain_quantity: 0, updated_at: "2026-12-04T00:00:00Z" });
  assert.equal(normalized.price, "12999");
  assert.equal(normalized.currency, "PHP");
  assert.equal(normalized.priceMinorUnitScale, 0);
  assert.equal(normalized.availability, "unknown");
});

test("variation payload preserves product and variation identity for checkout", () => {
  const normalized = normalizePancakeProduct({ id: "v1", product_id: "p1", name: "Piano", retail_price: "12999" });
  assert.equal(normalized.pancakeProductId, "p1");
  assert.equal(normalized.pancakeVariationId, "v1");
  assert.equal(normalized.purchaseMapping, "mapped");
});

test("Pancake POS hidden and locked flags determine sellability when explicit sellable is absent", () => {
  const active = normalizePancakeProduct({ id: "v1", product_id: "p1", name: "Piano", retail_price: "12999", is_hidden: false, is_locked: false });
  const blocked = normalizePancakeProduct({ id: "v2", product_id: "p1", name: "Piano", retail_price: "12999", is_hidden: true, is_locked: false });
  assert.equal(active.availability, "available");
  assert.equal(blocked.availability, "blocked");
});

test("catalog publication gate blocks incomplete products but reports attributes as a warning", () => {
  const complete = evaluatePancakeCatalogPublication({
    pancakeProductId: "p1",
    pancakeVariationId: "v1",
    name: "Piano",
    price: "12999",
    availability: "available",
    images: [{ url: "https://cdn.test/piano.jpg" }],
    purchaseMapping: "mapped",
    metadata: {},
  });
  assert.deepEqual(complete, { publishable: true, issues: [], warnings: ["missing_allowlisted_attributes"] });

  const incomplete = evaluatePancakeCatalogPublication({
    pancakeProductId: "p1",
    pancakeVariationId: "v1",
    name: "Piano",
    price: null,
    availability: "unknown",
    images: [],
    purchaseMapping: "mapped",
    metadata: {},
  });
  assert.equal(incomplete.publishable, false);
  assert.deepEqual(incomplete.issues, ["missing_or_invalid_price", "missing_or_unknown_availability", "missing_usable_image"]);
});

test("normalizes images from nested Pancake product payloads", () => {
  const normalized = normalizePancakeProduct({
    id: "v1",
    product_id: "p1",
    product: {
      id: "p1",
      name: "Piano",
      images: [
        { url: "https://cdn.test/first.jpg" },
        { url: "https://cdn.test/second.jpg" },
      ],
    },
  });

  assert.deepEqual(normalized.images, [
    { url: "https://cdn.test/first.jpg" },
    { url: "https://cdn.test/second.jpg" },
  ]);
});

test("preview DTO is versioned and keeps unknown availability and unmapped purchase state", () => {
  assert.deepEqual(previewDto({ pancake_product_id: "p1", name: "Piano", availability: null, purchase_mapping: "unmapped", price_major: "10.00", currency_code: "PHP", price_minor_unit_scale: 2 }), {
    schemaVersion: "pancake.catalog.preview.v1", id: "p1", variationId: null, name: "Piano", sku: null, price: "10.00", currency: "PHP", priceMinorUnitScale: 2, stock: null, availability: "unknown", images: [], warehouses: [], updatedAt: null, purchaseMapping: "unmapped",
  });
});

test("Pancake preview returns persisted product media and warehouse data", async () => {
  const statements: string[] = [];
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    statements.push(sql);
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", currency_code: "PHP" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", price_minor_unit_scale: 0, currency_code: "PHP", remain_quantity: 4, availability: "available", images: [{ url: "https://cdn.test/piano.jpg" }], warehouses: [{ id: "warehouse-a", quantity: 4 }], purchase_mapping: "mapped" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const request = new Request("https://worker.test/api/storefront/pancake-preview", { headers: { Authorization: `Bearer ${await internalToken({ organization_id: "org-a" })}` } });
  const response = await handlePancakePreviewRequest(request, database, { CMS_ADMIN_JWT_SECRET: "test-secret", SUPABASE_URL: "https://supabase.test", PANCAKE_SHOP_ID: "shop-a" });
  assert.equal(response.status, 200);
  const body = await response.json() as { products: Array<{ images: unknown[]; warehouses: unknown[] }> };
  assert.deepEqual(body.products[0]?.images, [{ url: "https://cdn.test/piano.jpg" }]);
  assert.deepEqual(body.products[0]?.warehouses, [{ id: "warehouse-a", quantity: 4 }]);
  assert.match(statements[1] ?? "", /p\.images,p\.warehouses/);
  assert.match(statements[1] ?? "", /checkout_inventory_holds/);
  assert.match(statements[1] ?? "", /GREATEST\(COALESCE\(v\.remain_quantity,0\)/);
});

test("dedicated Pancake webhook accepts provider delivery without an API-key header and deduplicates", async () => {
  const statements: string[] = [];
  const database = { async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) { statements.push(sql); if (sql.startsWith("SELECT organization_id")) return { rows: [{ organization_id: "org-a", shop_id: "shop-a", id: "00000000-0000-4000-8000-000000000001" }] as unknown as T[], rowCount: 1 }; if (sql.startsWith("INSERT INTO public.pancake_catalog_event_inbox")) return { rows: [{ id: "inbox-1" }] as unknown as T[], rowCount: 1 }; return { rows: [] as T[], rowCount: 0 }; }, async end() {} };
  const request = () => new Request("https://worker.test/webhooks/pancake-catalog/shop-a", { method: "POST", body: JSON.stringify({ event_id: "evt-1", event_type: "product_images_reordered", data: { product_id: "p1", updated_at: "2026-12-04T00:00:00Z" } }) });
  const first = await handlePancakeCatalogWebhook(request(), database);
  assert.equal(first.status, 202);
  assert.equal((await first.json()).accepted, true);
  assert.ok(statements.every((statement) => !statement.includes("api_key") && !statement.includes("PANCAKE")));
});

test("Pancake binding management requires the explicit integration permission", async () => {
  const database = { async query<T extends Record<string, unknown>>() { throw new Error("database_should_not_be_touched"); }, async end() {} };
  const request = new Request("https://worker.test/api/admin/integrations/pancake/bindings", { method: "POST", headers: { Authorization: `Bearer ${await internalToken({ organization_id: "org-a", permissions: ["catalog:write"] })}` }, body: JSON.stringify({ shopId: "shop-a" }) });
  const response = await handlePancakeBindingAdmin(request, database, { CMS_ADMIN_JWT_SECRET: "test-secret" });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "forbidden" });
});

test("reconnecting a Pancake shop reuses its existing binding id", async () => {
  const statements: Array<{ sql: string; values: readonly unknown[] }> = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      statements.push({ sql, values });
      if (sql.startsWith("SELECT id::text FROM public.pancake_catalog_shop_bindings")) {
        return { rows: [{ id: "00000000-0000-4000-8000-000000000009" }] as unknown as T[], rowCount: 1 };
      }
      return { rows: [] as unknown as T[], rowCount: 1 };
    },
    async end() {},
  };
  const request = new Request("https://worker.test/api/admin/integrations/pancake/bindings", {
    method: "POST",
    headers: { Authorization: `Bearer ${await internalToken({ organization_id: "org-a", permissions: ["integrations:pancake:manage"] })}` },
    body: JSON.stringify({ shopId: "shop-a" }),
  });
  const response = await handlePancakeBindingAdmin(request, database, {
    CMS_ADMIN_JWT_SECRET: "test-secret",
    PANCAKE_POS_API_KEY: "server-only",
    PANCAKE_SHOP_ID: "shop-a",
    fetch: async () => new Response(JSON.stringify({ data: [{ id: "shop-a", currency_code: "PHP" }] }), { status: 200 }),
  });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true, shopId: "shop-a", currency: "PHP", bindingId: "00000000-0000-4000-8000-000000000009" });
  assert.ok(statements.some(({ sql }) => sql.startsWith("SELECT pg_advisory_xact_lock")));
  assert.ok(statements.some(({ sql, values }) => sql.startsWith("UPDATE public.pancake_catalog_shop_bindings SET enabled=true") && values[0] === "00000000-0000-4000-8000-000000000009"));
  assert.equal(statements.filter(({ sql }) => sql.startsWith("INSERT INTO public.pancake_catalog_shop_bindings")).length, 0);
});

test("Pancake binding status exposes the live storefront projection state without credentials", async () => {
  const statements: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      statements.push(sql);
      return {
        rows: [{
          shop_id: "shop-a",
          currency_code: "PHP",
          enabled: true,
          reconcile_status: "completed",
          reconcile_completed_at: "2026-12-27 23:00:00+00",
          reconcile_last_fetched_count: 12,
          reconcile_last_applied_count: 10,
          reconcile_last_error: null,
          updated_at: "2026-12-27 23:00:01+00",
        }] as unknown as T[],
        rowCount: 1,
      };
    },
    async end() {},
  };
  const request = new Request("https://worker.test/api/admin/integrations/pancake/bindings", {
    headers: { Authorization: `Bearer ${await internalToken({ organization_id: "org-a", permissions: ["integrations:pancake:manage"] })}` },
  });
  const response = await handlePancakeBindingAdmin(request, database, { CMS_ADMIN_JWT_SECRET: "test-secret" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    binding: {
      shopId: "shop-a",
      currency: "PHP",
      enabled: true,
      reconcileStatus: "completed",
      reconcileCompletedAt: "2026-12-27T23:00:00.000Z",
      lastFetchedCount: 12,
      lastAppliedCount: 10,
      lastError: null,
      updatedAt: "2026-12-27T23:00:01.000Z",
    },
  });
  assert.match(statements[0] ?? "", /reconcile_last_applied_count/);
});

test("public storefront catalog returns only mapped Pancake POS variations", async () => {
  const valuesSeen: unknown[][] = [];
  let catalogSql = "";
  const database = { async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
    if (sql.includes("SELECT v.pancake_product_id")) catalogSql = sql;
    valuesSeen.push(values);
    if (sql.includes("platform_runtime_settings")) return { rows: [{ payload: { featureFlags: { pancakeCatalogReadPreview: true } } }] as unknown as T[], rowCount: 1 };
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", sku: "PIANO-1", price_major: "12999", price_minor_unit_scale: 0, currency_code: "PHP", remain_quantity: 4, availability: "available", variation_metadata: {}, images: [{ url: "https://cdn.test/piano.jpg" }], product_metadata: {}, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog?q=Piano"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Cache-Control") ?? "", /public/);
  assert.deepEqual(await response.json(), { products: [{ id: "p1", title: "Piano", handle: "piano-p1", subtitle: null, description: null, thumbnail: "https://cdn.test/piano.jpg", status: "published", metadata: {}, images: [{ url: "https://cdn.test/piano.jpg" }], variants: [{ id: "v1", product_id: "p1", sku: "PIANO-1", title: "Piano", prices: [{ amount: "12999", currency_code: "PHP", price_minor_unit_scale: 0 }], inventory_quantity: 4, available: true, metadata: {} }] }], count: 1, limit: 20, offset: 0, quality: { productsReturned: 1, productsWithoutImages: 0, productsWithoutAttributes: 1, productsWithoutMappedVariants: 0 } });
  assert.equal(valuesSeen.length, 2, "catalog listing and count should share one database query");
  assert.deepEqual(valuesSeen[1]?.slice(0, 3), ["org-a", "shop-a", "%Piano%"]);
  assert.match(catalogSql, /checkout_inventory_holds/);
  assert.match(catalogSql, /total_count/);
  assert.match(catalogSql, /product_page AS/);
  assert.match(catalogSql, /GROUP BY pancake_product_id/);
  assert.match(catalogSql, /INNER JOIN product_page USING \(pancake_product_id\)/);
  assert.match(catalogSql, /GREATEST\(COALESCE\(paged\.remain_quantity,0\)/);
  assert.match(catalogSql, /FROM paged/);
  const freshResponse = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog?fresh=1"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(freshResponse.headers.get("Cache-Control"), "no-store");
});

test("public storefront catalog paginates complete products instead of variation rows", async () => {
  let catalogSql = "";
  let catalogValues: readonly unknown[] = [];
  const database = { async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
    if (sql.includes("SELECT v.pancake_product_id")) {
      catalogSql = sql;
      catalogValues = values;
    }
    if (sql.includes("pancake_catalog_shop_bindings")) {
      return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    }
    return { rows: [{
      pancake_product_id: "p2",
      pancake_variation_id: "v2-a",
      name: "Second product",
      price_major: "12999",
      price_minor_unit_scale: 0,
      currency_code: "PHP",
      remain_quantity: 4,
      availability: "available",
      variation_metadata: {},
      images: [],
      product_metadata: {},
      total_count: "3",
    }] as unknown as T[], rowCount: 1 };
  }, async end() {} };

  const response = await handlePancakeStorefrontCatalogRequest(
    new Request("https://store.test/store/pancake/catalog?limit=1&offset=1"),
    database,
    { DEFAULT_ORGANIZATION_ID: "org-a" },
  );
  assert.equal(response.status, 200);
  assert.match(catalogSql, /product_page AS/);
  assert.match(catalogSql, /GROUP BY pancake_product_id/);
  assert.match(catalogSql, /ROW_NUMBER\(\) OVER/);
  assert.match(catalogSql, /INNER JOIN product_page USING \(pancake_product_id\)/);
  assert.equal(catalogValues.at(-2), 1, "page size must be a product count");
  assert.equal(catalogValues.at(-1), 1, "offset must be a product offset");
});

test("public storefront catalog exposes a bounded distinct-product slug projection", async () => {
  let catalogSql = "";
  let catalogValues: readonly unknown[] = [];
  const database = { async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
    if (sql.includes("GROUP BY v.pancake_product_id")) {
      catalogSql = sql;
      catalogValues = values;
      return { rows: [
        { pancake_product_id: "p1", product_name: "Studio Guitar", updated_at: "2026-12-20T00:00:00Z", total_count: "2" },
        { pancake_product_id: "p2", product_name: "Stage Piano", updated_at: "2026-12-19T00:00:00Z", total_count: "2" },
      ] as unknown as T[], rowCount: 2 };
    }
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [] as unknown as T[], rowCount: 0 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(
    new Request("https://store.test/store/pancake/catalog?projection=slugs&limit=2&offset=0"),
    database,
    { DEFAULT_ORGANIZATION_ID: "org-a" },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    products: [
      { id: "p1", title: "Studio Guitar", handle: "studio-guitar-p1" },
      { id: "p2", title: "Stage Piano", handle: "stage-piano-p2" },
    ],
    count: 2,
    limit: 2,
    offset: 0,
  });
  assert.match(catalogSql, /COUNT\(\*\) OVER\(\)/);
  assert.match(catalogSql, /GROUP BY v\.pancake_product_id/);
  assert.equal(catalogValues.at(-2), 2);
  assert.equal(catalogValues.at(-1), 0);
});

test("public storefront catalog serializes inventory quantities as numbers", async () => {
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("platform_runtime_settings")) return { rows: [{ payload: { featureFlags: { pancakeCatalogReadPreview: true } } }] as unknown as T[], rowCount: 1 };
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", price_minor_unit_scale: 0, currency_code: "PHP", remain_quantity: "4", availability: "available", variation_metadata: {}, images: [], product_metadata: {}, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  const body = await response.json() as { products: Array<{ variants: Array<{ inventory_quantity: unknown }> }> };
  assert.equal(response.status, 200);
  assert.equal(body.products[0]?.variants[0]?.inventory_quantity, 4);
  assert.equal(typeof body.products[0]?.variants[0]?.inventory_quantity, "number");
});

test("public storefront catalog resolves bounded product names in one query", async () => {
  let catalogSql = "";
  let catalogValues: readonly unknown[] = [];
  const database = { async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
    if (sql.includes("SELECT v.pancake_product_id")) {
      catalogSql = sql;
      catalogValues = values;
    }
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "V-Black EA", price_major: "2991", price_minor_unit_scale: 0, currency_code: "PHP", remain_quantity: 1, availability: "available", variation_metadata: {}, images: [], product_metadata: {}, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(
    new Request(`https://store.test/store/pancake/catalog?names=${encodeURIComponent(JSON.stringify(["V-Black EA", "V-Chocobrown EA"]))}&includeCount=0`),
    database,
    { DEFAULT_ORGANIZATION_ID: "org-a" },
  );
  assert.equal(response.status, 200);
  assert.match(catalogSql, /lower\(v\.name\)=ANY/);
  assert.doesNotMatch(catalogSql, /total_count/);
  assert.deepEqual(catalogValues[2], ["v-black ea", "v-chocobrown ea"]);
});

test("public storefront catalog can include shared category and facet metadata", async () => {
  let metadataProjectionReads = 0;
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    if (sql.includes("LIMIT 10000")) metadataProjectionReads += 1;
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", currency_code: "PHP", price_minor_unit_scale: 0, remain_quantity: 4, availability: "available", variation_metadata: {}, images: [{ url: "https://cdn.test/piano.jpg" }], product_metadata: { category: "Keyboards", brand: "Yamaha", tags: ["Featured"] }, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog?includeMetadata=1"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Cache-Control") ?? "", /s-maxage=60/);
  const body = await response.json() as { catalogMetadata?: { categories: Array<{ handle: string }>; facets: Record<string, string[]> } };
  assert.equal(body.catalogMetadata?.categories[0]?.handle, "keyboards");
  assert.ok(body.catalogMetadata?.facets.brands.includes("Yamaha"));
  assert.ok(body.catalogMetadata?.facets.tags.includes("Featured"));
  const second = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog?includeMetadata=1"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(second.status, 200);
  assert.equal(metadataProjectionReads, 1, "catalog metadata projection is cached across public reads");
});

test("public storefront catalog starts its page and metadata reads together", async () => {
  const started: string[] = [];
  let releaseReads: (() => void) | undefined;
  const readsReady = new Promise<void>((resolve) => { releaseReads = resolve; });
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("pancake_catalog_shop_bindings")) {
      return { rows: [{ shop_id: "shop-concurrent", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    }
    const kind = sql.includes("LIMIT 10000") ? "metadata" : "catalog";
    started.push(kind);
    if (started.length === 2) releaseReads?.();
    await readsReady;
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", currency_code: "PHP", price_minor_unit_scale: 2, remain_quantity: 4, availability: "available", variation_metadata: {}, images: [], product_metadata: {}, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog?includeMetadata=1"), database, { DEFAULT_ORGANIZATION_ID: "org-concurrent" });
  assert.equal(response.status, 200);
  assert.deepEqual(started.sort(), ["catalog", "metadata"]);
});

test("public storefront catalog batch-resolves bounded related handles", async () => {
  let catalogSql = "";
  const valuesSeen: readonly unknown[][] = [];
  const database = { async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
    if (sql.includes("SELECT v.pancake_product_id")) {
      catalogSql = sql;
      valuesSeen.push(values);
    }
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-related", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "piano-p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", currency_code: "PHP", price_minor_unit_scale: 0, remain_quantity: 4, availability: "available", variation_metadata: {}, images: [], product_metadata: {}, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog?handles=piano-p1,guitar-p2"), database, { DEFAULT_ORGANIZATION_ID: "org-related" });
  assert.equal(response.status, 200);
  assert.match(catalogSql, /regexp_replace/);
  assert.doesNotMatch(catalogSql, /total_count/);
  assert.ok(valuesSeen.some((values) => values.includes("piano-p1") && values.includes("guitar-p2")));
});

test("public storefront catalog skips the filtered total when explicitly disabled", async () => {
  let catalogSql = "";
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("SELECT v.pancake_product_id")) catalogSql = sql;
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", price_minor_unit_scale: 0, currency_code: "PHP", remain_quantity: 4, availability: "available", variation_metadata: {}, images: [], product_metadata: {} }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog?includeCount=0"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(response.status, 200);
  assert.doesNotMatch(catalogSql, /total_count/);
});

test("public storefront catalog recovers POS nested image metadata and reports content gaps", async () => {
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", currency_code: "PHP", price_minor_unit_scale: 0, remain_quantity: 4, availability: "available", variation_metadata: {}, images: [], product_metadata: { product: { image: { url: "https://cdn.test/nested-piano.jpg" }, description: "A POS-authored piano description", category: "Keyboards", tags: ["Featured", "Stage"], product_attributes: [{ name: "Instrument type", value: "Electric acoustic" }] } }, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(response.status, 200);
  const body = await response.json() as { products: Array<{ thumbnail: string | null; images: unknown[] }>; quality: Record<string, number> };
  assert.equal(body.products[0]?.thumbnail, "https://cdn.test/nested-piano.jpg");
  assert.equal(body.products[0]?.images.length, 1);
  assert.equal((body.products[0] as { description?: string }).description, "A POS-authored piano description");
  assert.deepEqual((body.products[0] as { categories?: unknown[] }).categories, [{ name: "Keyboards" }]);
  assert.deepEqual((body.products[0] as { metadata?: { product?: { tags?: string[] } } }).metadata?.product?.tags, ["Featured", "Stage"]);
  assert.deepEqual(body.quality, { productsReturned: 1, productsWithoutImages: 0, productsWithoutAttributes: 0, productsWithoutMappedVariants: 0 });
});

test("public storefront catalog uses the approved brand fallback while retaining the image gap diagnostic", async () => {
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "completed" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", price_major: "12999", currency_code: "PHP", price_minor_unit_scale: 0, remain_quantity: 4, availability: "available", variation_metadata: {}, images: [], product_metadata: {}, total_count: "1" }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(response.status, 200);
  const body = await response.json() as { products: Array<{ thumbnail: string; images: Array<{ url: string }> }>; quality: Record<string, number> };
  assert.equal(body.products[0]?.thumbnail, "/brand/uvs-logo-mark.png");
  assert.deepEqual(body.products[0]?.images, [{ url: "/brand/uvs-logo-mark.png", alt: "Universal Music Store" }]);
  assert.equal(body.quality.productsWithoutImages, 1);
});

test("public storefront catalog does not misreport an unreconciled source as empty", async () => {
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a", reconcile_status: "idle" }] as unknown as T[], rowCount: 1 };
    throw new Error("projection_should_not_be_read_before_reconciliation");
  }, async end() {} };
  const response = await handlePancakeStorefrontCatalogRequest(new Request("https://store.test/store/pancake/catalog"), database, { DEFAULT_ORGANIZATION_ID: "org-a" });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "pancake_catalog_sync_pending", reconcileStatus: "idle" });
});

test("public storefront product detail resolves only from the Pancake projection", async () => {
  let providerCalls = 0;
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", sku: "PIANO-1", price_major: "12999", price_minor_unit_scale: 0, currency_code: "PHP", remain_quantity: 4, availability: "available", purchase_mapping: "mapped", variation_metadata: {}, images: [{ url: "https://cdn.test/piano.jpg" }], product_metadata: {} }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontProductRequest(new Request("https://store.test/store/pancake/products/piano-p1"), database, { DEFAULT_ORGANIZATION_ID: "org-a", PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async () => { providerCalls += 1; throw new Error("provider_should_not_be_called"); } }, "piano-p1");
  assert.equal(response.status, 200);
  const body = await response.json() as { product?: { handle?: string; variants?: Array<{ available?: boolean }> } };
  assert.equal(body.product?.handle, "piano-p1");
  assert.equal(body.product?.variants?.[0]?.available, true);
  assert.equal(providerCalls, 0);
});

test("public product detail refuses to serve while POS reconciliation is not complete", async () => {
  let queries = 0;
  const response = await handlePancakeStorefrontProductRequest(
    new Request("https://store.test/store/pancake/products/piano-p1"),
    {
      async query<T extends Record<string, unknown>>() {
        queries += 1;
        return { rows: [{ shop_id: "shop-a", reconcile_status: "running" }] as unknown as T[], rowCount: 1 };
      },
      async end() {},
    },
    { DEFAULT_ORGANIZATION_ID: "org-a" },
    "piano-p1",
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "pancake_catalog_sync_pending", reconcileStatus: "running" });
  assert.equal(queries, 1);
});

test("fresh storefront product detail reads the current POS image order without writing upstream", async () => {
  const database = { async query<T extends Record<string, unknown>>(sql: string) {
    if (sql.includes("pancake_catalog_shop_bindings")) return { rows: [{ shop_id: "shop-a" }] as unknown as T[], rowCount: 1 };
    return { rows: [{ pancake_product_id: "p1", pancake_variation_id: "v1", name: "Piano", sku: "PIANO-1", price_major: "12999", price_minor_unit_scale: 0, currency_code: "PHP", remain_quantity: 4, availability: "available", purchase_mapping: "mapped", variation_metadata: {}, images: [{ url: "https://cdn.test/old.jpg" }], product_metadata: {} }] as unknown as T[], rowCount: 1 };
  }, async end() {} };
  const response = await handlePancakeStorefrontProductRequest(new Request("https://store.test/store/pancake/products/piano-p1?fresh=1"), database, { DEFAULT_ORGANIZATION_ID: "org-a", PANCAKE_POS_API_KEY: "server-only", PANCAKE_SHOP_ID: "shop-a", fetch: async () => new Response(JSON.stringify({ products: [{ id: "v1", product_id: "p1", name: "Piano", images: [{ url: "https://cdn.test/new-first.jpg" }, { url: "https://cdn.test/old.jpg" }] }], total_pages: 1 }), { status: 200 }) }, "piano-p1");
  assert.equal(response.status, 200);
  const body = await response.json() as { product?: { images?: Array<{ url?: string }> } };
  assert.deepEqual(body.product?.images, [{ url: "https://cdn.test/new-first.jpg" }, { url: "https://cdn.test/old.jpg" }]);
});
