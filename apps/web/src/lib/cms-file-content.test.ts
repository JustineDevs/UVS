import assert from "node:assert/strict";
import test from "node:test";
import {
  FILE_CMS_PAGES,
  fileCmsPagePreviewPath,
  getFileCmsPage,
  getFileCmsPageBlocks,
  parseFileCmsPage,
} from "./cms-file-content";

test("file CMS catalog contains one canonical document for every editable storefront surface", () => {
  const slugs = FILE_CMS_PAGES.map((page) => page.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.ok(slugs.includes(""));
  assert.ok(slugs.includes("about"));
  assert.ok(slugs.includes("checkout"));
});

test("file CMS catalog resolves route previews from the document", () => {
  assert.equal(getFileCmsPage("/about/")?.route, "/about");
  assert.equal(fileCmsPagePreviewPath("product"), "/shop");
  assert.equal(fileCmsPagePreviewPath("missing"), null);
});

test("file sections are converted to safe editor blocks", () => {
  assert.deepEqual(getFileCmsPageBlocks("about"), []);
  assert.deepEqual(getFileCmsPageBlocks("missing"), []);
});

test("file sections reject components outside the shared registry", () => {
  assert.throws(
    () => parseFileCmsPage({
      schemaVersion: 1,
      slug: "unsafe",
      title: "Unsafe",
      route: "/unsafe",
      renderer: "blocks",
      sections: [{ id: "unknown", type: "invented-component", settings: {} }],
    }),
    /Unknown CMS component/,
  );
});
