import assert from "node:assert/strict";
import test from "node:test";
import { STOREFRONT_CMS_PAGES, storefrontPreviewPath } from "./storefront-cms-pages";

test("CMS page registry contains editable storefront content only", () => {
  const titles = STOREFRONT_CMS_PAGES.map((page) => page.title);
  assert.ok(titles.includes("About"));
  assert.ok(titles.includes("Product detail template"));
  assert.equal(titles.some((title) => ["Welcome", "Search", "Collections", "Collection Detail Template", "Site map", "Preferences"].includes(title)), false);
});

test("CMS page registry resolves native preview routes", () => {
  assert.equal(storefrontPreviewPath("about"), "/about");
  assert.equal(storefrontPreviewPath("product"), "/shop");
  assert.equal(storefrontPreviewPath("collection"), null);
  assert.equal(storefrontPreviewPath("preferences"), null);
});
