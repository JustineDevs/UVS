"use strict";

const TARGETS = Object.freeze({
  preview: Object.freeze({
    api: "https://uvs-backend-preview.pcg0255.workers.dev",
    site: "https://preview.uvmusicstore.shop",
  }),
  production: Object.freeze({
    api: "https://uvs-backend-production.pcg0255.workers.dev",
    site: "https://uvmusicstore.shop",
  }),
});
const PRODUCTION_API_ORIGIN = TARGETS.production.api;

function origin(value, name) {
  try {
    const parsed = new URL(String(value || "").trim());
    if (parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) throw new Error();
    return parsed.origin;
  } catch {
    throw new Error(`${name} must be a clean absolute URL`);
  }
}

function assertStorefrontDeploymentBoundary(env = process.env) {
  const configuredApis = [env.API_URL, env.NEXT_PUBLIC_API_URL]
    .map((value) => value?.trim())
    .filter(Boolean);
  const apiOrigins = configuredApis.map((value) => origin(value, "API_URL"));
  if (new Set(apiOrigins).size > 1) {
    throw new Error("API_URL and NEXT_PUBLIC_API_URL must target the same Worker");
  }

  // Local development and non-Vercel CI must never be able to point at the
  // production Worker. Preview or loopback targets remain valid for local
  // testing, while production targeting is reserved for the production
  // Vercel deployment boundary below.
  if (env.VERCEL !== "1") {
    if (apiOrigins.includes(PRODUCTION_API_ORIGIN)) {
      throw new Error("Local/non-Vercel Storefront must not target the production Worker");
    }
    return { checked: false, target: null };
  }
  const target = String(env.VERCEL_ENV || "").trim().toLowerCase();
  const expected = TARGETS[target];
  if (!expected) throw new Error(`Unsupported Vercel deployment target: ${target || "missing"}`);
  if (target === "production" && String(env.VERCEL_GIT_COMMIT_REF || "").trim() !== "main") {
    throw new Error("Production Storefront must build from the main branch");
  }
  const api = apiOrigins[0] ?? origin("", "API_URL");
  if (api !== expected.api) throw new Error(`Storefront ${target} must use ${expected.api}, received ${api}`);
  for (const [name, value] of [["NEXT_PUBLIC_SITE_URL", env.NEXT_PUBLIC_SITE_URL], ["PUBLIC_STOREFRONT_URL", env.PUBLIC_STOREFRONT_URL], ["NEXT_PUBLIC_STOREFRONT_URL", env.NEXT_PUBLIC_STOREFRONT_URL]]) {
    if (value && origin(value, name) !== expected.site) throw new Error(`Storefront ${target} ${name} must use ${expected.site}`);
  }
  return { checked: true, target };
}

module.exports = { TARGETS, assertStorefrontDeploymentBoundary };
