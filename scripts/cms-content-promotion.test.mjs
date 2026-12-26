import assert from "node:assert/strict";
import test from "node:test";
import { FORBIDDEN_CONTENT_TABLES, PUBLIC_CONTENT_TABLES, validatePromotion } from "./cms-content-promotion.mjs";

test("promotion allowlist contains only public CMS surfaces", () => {
  assert.deepEqual(PUBLIC_CONTENT_TABLES, [
    "cms_pages",
    "cms_navigation",
    "cms_category_content",
    "cms_blog_posts",
    "cms_media",
    "storefront_home_content",
  ]);
  for (const table of FORBIDDEN_CONTENT_TABLES) assert.ok(!PUBLIC_CONTENT_TABLES.includes(table));
});

test("promotion rejects same-tenant and production-target writes", () => {
  assert.throws(() => validatePromotion({ sourceOrg: "uvs-production", targetOrg: "uvs-production" }), /must_differ/);
  assert.throws(() => validatePromotion({ sourceOrg: "uvs-preview", targetOrg: "uvs-production" }), /production_cannot/);
  assert.deepEqual(validatePromotion({ sourceOrg: "uvs-production", targetOrg: "uvs-preview" }), { sourceOrg: "uvs-production", targetOrg: "uvs-preview", apply: false });
});
