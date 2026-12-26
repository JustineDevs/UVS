/**
 * Load the repo-root env file into `process.env` before Next reads config.
 * Used by the unified web app `next.config.*` only.
 *
 * Kept under `scripts/` (not `scripts/stress-test/`) so production and CI builds never depend on test-only paths.
 */
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

/**
 * Apply vars from a root env file without letting `NODE_ENV` leak into the Next.js process.
 * Local repo `.env.local` stays on development defaults, while `.env.production` mirrors the
 * production host config. Letting dotenv overwrite the process value would still break
 * `next dev` / `next build` because Next manages its own mode.
 */
function envValueUnset(key) {
  const v = process.env[key];
  return v === undefined || String(v).trim() === "";
}

function readEnvFileUtf8(filePath) {
  return fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
}

function applyRootEnvFile(filePath, overrideExisting) {
  if (!fs.existsSync(filePath)) return;
  const parsed = dotenv.parse(readEnvFileUtf8(filePath));
  for (const [key, value] of Object.entries(parsed)) {
    if (key === "NODE_ENV") continue;
    if (overrideExisting) {
      if (String(value).trim() === "") {
        continue;
      }
      process.env[key] = value;
      continue;
    }
    if (envValueUnset(key)) {
      process.env[key] = value;
    }
  }
}

function loadMonorepoRootEnv(fromConfigDir) {
  const root = path.resolve(fromConfigDir, "../..");
  // Next sets NODE_ENV=production for every `next build`, including local
  // builds. Only Vercel is an actual deployment boundary; a local build/start
  // must never silently select the production env file or Worker.
  const isVercelBuild = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  const envFileName =
    isVercelBuild && process.env.NODE_ENV === "production"
      ? ".env.production"
      : ".env.local";
  const envFilePath = path.join(root, envFileName);
  const invalidationKey = "STOREFRONT_INTERNAL_INVALIDATION_SECRET";
  const invalidationBefore = process.env[invalidationKey];
  // The app launcher owns the local public origin so the unified web app never
  // generates callbacks or cookies for a stale Supabase Auth origin.
  const runtimePublicSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const runtimeSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const runtimeStorefrontUrl = process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim();
  const runtimePublicStorefrontUrl = process.env.PUBLIC_STOREFRONT_URL?.trim();
  // Local development must use the checked-in local environment even when a
  // parent shell still exports values from an older or production Worker.
  // Vercel can invoke Next's config loader before it sets NODE_ENV to
  // "production", so deployment-provided values must be authoritative whenever
  // the platform marker is present. This prevents .env.local from replacing a
  // Preview/Production Worker URL with localhost during `vercel build`.
  applyRootEnvFile(envFilePath, !isVercelBuild);
  if (runtimePublicSiteUrl) {
    process.env.NEXT_PUBLIC_SITE_URL = runtimePublicSiteUrl;
  }
  if (runtimeSiteUrl) {
    process.env.NEXT_PUBLIC_SITE_URL = runtimeSiteUrl;
  }
  if (runtimeStorefrontUrl) {
    process.env.NEXT_PUBLIC_STOREFRONT_URL = runtimeStorefrontUrl;
  }
  if (runtimePublicStorefrontUrl) {
    process.env.PUBLIC_STOREFRONT_URL = runtimePublicStorefrontUrl;
  }
  if (invalidationBefore?.trim() && !process.env[invalidationKey]?.trim()) {
    process.env[invalidationKey] = invalidationBefore;
  }
}

module.exports = { loadMonorepoRootEnv };
