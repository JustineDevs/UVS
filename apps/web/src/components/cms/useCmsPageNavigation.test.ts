import assert from "node:assert/strict";
import test from "node:test";
import {
  cmsAvailablePageCount,
  cmsPageListSignature,
  filterCmsBuilderPages,
  filterCmsStorefrontPages,
  type BuilderPage,
} from "./useCmsPageNavigation";
import type { StorefrontCmsPage } from "./storefront-cms-pages";

const editablePages: BuilderPage[] = [
  { id: "home", title: "Home page", slug: "home", status: "published" },
  { id: "about", title: "About", slug: "/about", status: "draft" },
];

const storefrontPages: StorefrontCmsPage[] = [
  { id: "storefront:home", slug: "home", title: "Home" },
  { id: "storefront:shop", slug: "shop", title: "Shop" },
  { id: "storefront:about", slug: "about", title: "About" },
];

test("page search matches title and slug without mutating source pages", () => {
  assert.deepEqual(filterCmsBuilderPages(editablePages, " ABOUT "), [editablePages[1]]);
  assert.deepEqual(filterCmsBuilderPages(editablePages, ""), editablePages);
  assert.deepEqual(editablePages.map((page) => page.id), ["home", "about"]);
});

test("storefront pages disappear once their slug is editable", () => {
  assert.deepEqual(
    filterCmsStorefrontPages(storefrontPages, editablePages, ""),
    [storefrontPages[1]],
  );
  assert.deepEqual(filterCmsStorefrontPages(storefrontPages, editablePages, "shop"), [
    storefrontPages[1],
  ]);
});

test("page count and signature reflect the deduplicated page surface", () => {
  assert.equal(cmsAvailablePageCount(editablePages, storefrontPages), 3);
  assert.equal(cmsPageListSignature(editablePages, storefrontPages), "home:home|about:/about|3");
});
