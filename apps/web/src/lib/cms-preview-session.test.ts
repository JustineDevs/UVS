import assert from "node:assert/strict";
import test from "node:test";
import { cmsPreviewOrganizationId, createCmsPreviewBootstrap, createCmsPreviewSession, readCmsPreviewBootstrap, readCmsPreviewSession } from "./cms-preview-session";

test("preview tenant binding prefers the CMS tenant and falls back for compatibility", () => {
  process.env.CMS_ORGANIZATION_ID = "cms-org";
  process.env.DEFAULT_ORGANIZATION_ID = "legacy-org";
  assert.equal(cmsPreviewOrganizationId(), "cms-org");
  delete process.env.CMS_ORGANIZATION_ID;
  assert.equal(cmsPreviewOrganizationId(), "legacy-org");
  delete process.env.DEFAULT_ORGANIZATION_ID;
});

test("CMS preview sessions are signed, scoped to a slug, and expire", () => {
  process.env.CMS_PREVIEW_SESSION_SECRET = "test-preview-secret";
  const value = createCmsPreviewSession({ slug: "about", locale: "en", token: "draft-token", kind: "page", organizationId: "org-1" }, 100);
  assert.ok(value);
  assert.deepEqual(readCmsPreviewSession(value, "about", 101), { slug: "about", locale: "en", token: "draft-token", kind: "page", organizationId: "org-1" });
  assert.equal(readCmsPreviewSession(value, "other", 101), null);
  assert.equal(readCmsPreviewSession(value, "about", 100 + 15 * 60), null);
  delete process.env.CMS_PREVIEW_SESSION_SECRET;
});

test("CMS preview sessions reject tampering", () => {
  process.env.CMS_PREVIEW_SESSION_SECRET = "test-preview-secret";
  const value = createCmsPreviewSession({ slug: "about", locale: "en", token: "draft-token", kind: "page", organizationId: "org-1" }, 100)!;
  const [payload, signature] = value.split(".");
  assert.equal(readCmsPreviewSession(`${payload.slice(0, -1)}x.${signature}`, "about", 101), null);
  delete process.env.CMS_PREVIEW_SESSION_SECRET;
});

test("CMS preview sessions preserve the content kind", () => {
  process.env.CMS_PREVIEW_SESSION_SECRET = "test-preview-secret";
  const value = createCmsPreviewSession({ slug: "news", locale: "en", token: "draft-token", kind: "blog", organizationId: "org-1" }, 100)!;
  assert.equal(readCmsPreviewSession(value, "news", 101)?.kind, "blog");
  delete process.env.CMS_PREVIEW_SESSION_SECRET;
});

test("cross-origin preview bootstrap encrypts the draft token and preserves the session", () => {
  process.env.CMS_PREVIEW_SESSION_SECRET = "test-preview-secret";
  const ticket = createCmsPreviewBootstrap({ slug: "about", locale: "en", token: "draft-token", kind: "page", organizationId: "org-1" }, 100);
  assert.ok(ticket);
  assert.doesNotMatch(ticket, /draft-token/);
  assert.deepEqual(readCmsPreviewBootstrap(ticket, "about", 100), {
    slug: "about",
    locale: "en",
    token: "draft-token",
    kind: "page",
    organizationId: "org-1",
  });
});
