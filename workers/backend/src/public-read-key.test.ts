import assert from "node:assert/strict";
import test from "node:test";
import { publicReadKey } from "./router.ts";

const env = { CMS_ORGANIZATION_ID: "org_preview" };

test("includes public CMS experiments in the tenant-scoped edge-read set", () => {
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/experiments"), env),
    "org_preview:/store/experiments",
  );
});

test("includes published CMS page reads with their locale in the key", () => {
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/pages/about?locale=en"), env),
    "org_preview:/store/pages/about?locale=en",
  );
});

test("keeps locale and route shape in category public-read keys", () => {
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/categories/guitars?locale=fil"), env),
    "org_preview:/store/categories/guitars?locale=fil",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/categories?locale=en"), env),
    "org_preview:/store/categories?locale=en",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/categories/guitars/extra?locale=en"), env),
    null,
  );
});

test("includes public blog and sitemap reads without admitting admin paths", () => {
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/blog?locale=en"), env),
    "org_preview:/store/blog?locale=en",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/blog/hello?locale=en"), env),
    "org_preview:/store/blog/hello?locale=en",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/sitemap"), env),
    "org_preview:/store/sitemap",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/api/admin/cms/blog"), env),
    null,
  );
});

test("includes projection-backed catalog reads while preserving fresh-query isolation", () => {
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/pancake/catalog?limit=24&includeMetadata=1"), env),
    "org_preview:/store/pancake/catalog?limit=24&includeMetadata=1",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/pancake/catalog?fresh=1"), env),
    "org_preview:/store/pancake/catalog?fresh=1",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/pancake/catalog/categories"), env),
    "org_preview:/store/pancake/catalog/categories",
  );
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/pancake/catalog/facets?category=guitars"), env),
    "org_preview:/store/pancake/catalog/facets?category=guitars",
  );
});
