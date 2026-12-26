#!/usr/bin/env node
/**
 * Verifies the repository-side CMS Preview/Production topology as one contract.
 * This intentionally checks structure and policy, never secret values.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const errors = [];

function read(relativePath) {
  const fullPath = path.join(root, relativePath);
  if (!fs.existsSync(fullPath)) {
    errors.push(`missing required file: ${relativePath}`);
    return "";
  }
  return fs.readFileSync(fullPath, "utf8");
}

function requireText(file, patterns) {
  const source = read(file);
  for (const [label, pattern] of patterns) {
    if (!pattern.test(source)) errors.push(`${file}: missing ${label}`);
  }
}

requireText("packages/platform-data/src/cms-component-registry.ts", [
  ["canonical visual component definitions", /export const CMS_COMPONENT_DEFINITIONS/],
  ["safe style allowlist", /SAFE_STYLE_PROPERTIES|isSafeCmsStyleKey/],
]);

requireText("apps/web/src/components/cms/CmsPageBuilder.tsx", [
  ["registry-backed builder palette", /CMS_COMPONENT_DEFINITIONS|UVS_DEFINITIONS/],
  ["postMessage bridge", /postMessage/],
]);

requireText("apps/web/src/app/api/cms/preview/route.ts", [
  ["session cookie validation", /readCmsPreviewSession/],
  ["preview response policy", /applyCmsPreviewHeaders/],
  ["raw token rejection", /searchParams\.has\("token"\)/],
]);

requireText("apps/web/src/app/preview/p/[slug]/page.tsx", [
  ["dynamic preview loader", /loadCmsPagePreviewPublic/],
  ["signed preview session", /readCmsPreviewSession/],
]);

requireText("apps/web/src/app/(public)/p/[slug]/page.tsx", [
  ["ISR boundary", /export const revalidate\s*=\s*60/],
  ["published static paths", /generateStaticParams/],
  ["delivery loader", /loadCmsPagePublic/],
]);

requireText("apps/web/src/app/(public)/blog/[slug]/page.tsx", [
  ["blog ISR boundary", /export const revalidate\s*=\s*60/],
  ["blog static paths", /generateStaticParams/],
  ["published blog loader", /loadCmsBlogPostPublic/],
]);

requireText("apps/web/src/lib/cms-preview-policy.ts", [
  ["private no-store policy", /private, no-store/],
  ["noindex policy", /noindex, nofollow, noarchive/],
]);

requireText("apps/web/src/lib/cms-webhook-policy.ts", [
  ["publish event", /content\.publish/],
  ["unpublish event", /content\.unpublish/],
  ["archive event", /content\.archive/],
]);

requireText("apps/web/src/app/api/webhooks/cms/route.ts", [
  ["webhook signature verification", /verifyCmsWebhookSignature/],
  ["path invalidation", /revalidatePath/],
  ["tag invalidation", /revalidateTag/],
]);

requireText("workers/backend/src/cron.ts", [
  ["catalog reconciliation scheduler", /enqueuePancakeCatalogReconciles/],
  ["completion cooldown", /reconcile_completed_at/],
  ["reconciliation job", /pancake-catalog-reconcile\.v1/],
]);

requireText(".github/workflows/storefront-cron.yml", [
  ["protected catalog reconciliation task", /\/internal\/cron\/pancake-catalog-reconcile/],
  ["one-minute schedule", /cron:\s*["']\* \* \* \* \*["']/],
]);

requireText("wrangler.jsonc", [
  ["production organization configuration", /"CMS_ORGANIZATION_ID"\s*:\s*"[^"_][^"]*"/],
  ["production default organization configuration", /"DEFAULT_ORGANIZATION_ID"\s*:\s*"[^"_][^"]*"/],
]);

requireText("scripts/cloudflare-worker-config-preflight.mjs", [
  ["production tenant safety gate", /placeholder values are forbidden/],
]);

const topologyDoc = read("docs/architecture/cms-topology.md");
if (topologyDoc && !/Separate Preview and Production deployment projects\/domains/.test(topologyDoc)) {
  errors.push("docs/architecture/cms-topology.md: missing external deployment gate");
}
if (topologyDoc && /e2e-admin/.test(topologyDoc)) {
  errors.push("docs/architecture/cms-topology.md: stale e2e-admin production tenant reference");
}

if (errors.length) {
  for (const error of errors) console.error(`[cms-topology] ${error}`);
  process.exitCode = 1;
} else {
  console.log("[cms-topology] Preview/Production, builder, webhook, and catalog seams are present");
}
