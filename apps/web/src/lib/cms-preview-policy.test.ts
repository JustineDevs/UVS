import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCmsPreviewHeaders,
  isCmsPreviewRequest,
  PREVIEW_CACHE_CONTROL,
  PREVIEW_ROBOTS,
  stripRawCmsPreviewToken,
} from "./cms-preview-policy";

test("preview requests are explicitly private and non-indexable", () => {
  assert.equal(isCmsPreviewRequest(new Request("https://store.test/preview/p/about")), true);
  const headers = new Headers();
  applyCmsPreviewHeaders(headers);
  assert.equal(headers.get("Cache-Control"), PREVIEW_CACHE_CONTROL);
  assert.equal(headers.get("X-Robots-Tag"), PREVIEW_ROBOTS);
  assert.equal(headers.get("Referrer-Policy"), "no-referrer");
});

test("raw preview tokens in public URLs are not treated as an authenticated preview", () => {
  assert.equal(isCmsPreviewRequest(new Request("https://store.test/p/about?preview=secret")), false);
  const clean = stripRawCmsPreviewToken(new URL("https://store.test/p/about?preview=secret&ref=editor"));
  assert.equal(clean?.toString(), "https://store.test/p/about?ref=editor");
  assert.equal(stripRawCmsPreviewToken(new URL("https://store.test/p/about")), null);
  const blogClean = stripRawCmsPreviewToken(new URL("https://store.test/blog/preview?slug=news&token=secret"));
  assert.equal(blogClean?.searchParams.has("token"), false);
  assert.equal(blogClean?.searchParams.get("slug"), "news");
  const unrelated = stripRawCmsPreviewToken(new URL("https://store.test/newsletter/confirm?token=secret"));
  assert.equal(unrelated, null);
});

test("ordinary public pages remain outside preview policy", () => {
  assert.equal(isCmsPreviewRequest(new Request("https://store.test/p/about")), false);
  assert.equal(isCmsPreviewRequest(new Request("https://store.test/?adminPreview=0")), false);
});
