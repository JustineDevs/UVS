#!/usr/bin/env node
/**
 * Read-only deployment smoke checks for the Worker topology.
 *
 * Override UVS_WORKER_SMOKE_URLS with a comma-separated list when checking a
 * different preview environment. No mutation route is called by this script.
 */
const defaultUrls = [
  "https://uvs-backend-preview.pcg0255.workers.dev",
  "https://uvs-backend-production.pcg0255.workers.dev",
];

const urls = (process.env.UVS_WORKER_SMOKE_URLS ?? defaultUrls.join(","))
  .split(",")
  .map((value) => value.trim().replace(/\/$/, ""))
  .filter(Boolean);

const requireCatalogProducts = process.env.UVS_REQUIRE_CATALOG_PRODUCTS === "1";
const requireCatalogBinding = process.env.UVS_REQUIRE_CATALOG_BINDING === "1";
const expectedWorkerCommit = process.env.UVS_EXPECTED_WORKER_COMMIT?.trim() ?? "";
const smokeAttempts = Number(process.env.UVS_WORKER_SMOKE_ATTEMPTS ?? 3);
const smokeDelayMs = Number(process.env.UVS_WORKER_SMOKE_DELAY_MS ?? 5000);

if (!Number.isInteger(smokeAttempts) || smokeAttempts < 1 || smokeAttempts > 12) {
  throw new Error("UVS_WORKER_SMOKE_ATTEMPTS must be an integer from 1 to 12");
}
if (!Number.isInteger(smokeDelayMs) || smokeDelayMs < 0 || smokeDelayMs > 30_000) {
  throw new Error("UVS_WORKER_SMOKE_DELAY_MS must be an integer from 0 to 30000");
}

if (urls.length === 0) {
  console.error("UVS_WORKER_SMOKE_URLS must contain at least one HTTPS Worker URL");
  process.exit(2);
}

function assertHttps(base) {
  const url = new URL(base);
  if (url.protocol !== "https:") throw new Error(`Worker smoke URL must use HTTPS: ${base}`);
  return url.origin;
}

async function check(base, path, expectedStatus, validate) {
  const url = `${base}${path}`;
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  const text = await response.text();
  let payload = null;
  try {
    payload = JSON.parse(text);
  } catch {
    // The error below includes a bounded response excerpt for diagnosis.
  }
  const acceptedStatuses = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  if (!acceptedStatuses.includes(response.status)) {
    throw new Error(`${url} expected ${acceptedStatuses.join(" or ")}, received ${response.status}: ${text.slice(0, 240)}`);
  }
  if (validate) validate(payload, response.status);
  return { path, status: response.status };
}

function objectPayload(payload, label) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error(`${label} returned a non-object JSON payload`);
  }
  return payload;
}

async function smoke(base) {
  const checks = [
    ["/health", 200, (payload) => {
      const value = objectPayload(payload, "/health");
      if (value.status !== "ok" || value.runtime !== "cloudflare_worker") {
        throw new Error("/health did not return the Worker liveness contract");
      }
    }],
    ["/healthz", 200, (payload) => {
      const value = objectPayload(payload, "/healthz");
      if (value.runtime !== "cloudflare_worker") throw new Error("/healthz is not Worker-native");
    }],
    ["/readyz", 200, (payload) => {
      const value = objectPayload(payload, "/readyz");
      if (value.databaseRoles?.app !== true) {
        throw new Error("/readyz did not prove the application database is ready");
      }
      if (value.catalog?.ready !== true) {
        throw new Error("/readyz did not prove an enabled POS catalog binding is ready");
      }
      if (!Object.hasOwn(value, "configuration") || !Object.hasOwn(value, "missingConfigurationCount")) {
        throw new Error("/readyz exposes the legacy Worker readiness contract; redeploy the reviewed Worker");
      }
      if (value.configuration !== "ready" || value.missingConfigurationCount !== 0) {
        throw new Error("/readyz did not prove the Worker runtime configuration is complete");
      }
      if (expectedWorkerCommit && value.deployment?.commitSha !== expectedWorkerCommit) {
        throw new Error(
          `/readyz is running commit ${value.deployment?.commitSha ?? "unknown"}, expected ${expectedWorkerCommit}`,
        );
      }
    }],
    ["/store/pancake/catalog?limit=1", [200, 404], (payload, status) => {
      const value = objectPayload(payload, "/store/pancake/catalog");
      if (status === 404 && value.error === "pancake_shop_not_configured" && !requireCatalogBinding) return;
      if (status !== 200) throw new Error(`/store/pancake/catalog returned ${status}: ${value.error ?? "unknown_error"}`);
      if (!Array.isArray(value.products)) throw new Error("/store/pancake/catalog did not return products[]");
      if (requireCatalogProducts && value.products.length === 0) {
        throw new Error("/store/pancake/catalog returned no products while UVS_REQUIRE_CATALOG_PRODUCTS=1");
      }
    }],
    ["/storefront/public-metadata", 200, (payload) => {
      const value = objectPayload(payload, "/storefront/public-metadata");
      if (!value.metadata || typeof value.metadata !== "object" || Array.isArray(value.metadata)) {
        throw new Error("/storefront/public-metadata did not return metadata{}");
      }
    }],
    ["/storefront/home", 200, (payload) => {
      const value = objectPayload(payload, "/storefront/home");
      if (!value.page && !value.home) throw new Error("/storefront/home did not return page or home content");
    }],
  ];
  const results = [];
  const failures = [];
  for (const [path, expectedStatus, validate] of checks) {
    try {
      results.push(await check(base, path, expectedStatus, validate));
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (failures.length > 0) throw new Error(failures.join("; "));
  return results;
}

const results = [];
for (const rawUrl of urls) {
  const base = assertHttps(rawUrl);
  let lastError;
  for (let attempt = 1; attempt <= smokeAttempts; attempt += 1) {
    try {
      const checks = await smoke(base);
      results.push({ base, checks });
      console.log(`PASS ${base}: ${checks.map(({ path, status }) => `${path}=${status}`).join(", ")}`);
      lastError = undefined;
      break;
    } catch (error) {
      lastError = error;
      if (attempt < smokeAttempts) await new Promise((resolve) => setTimeout(resolve, smokeDelayMs));
    }
  }
  if (lastError) {
    console.error(`FAIL ${base} after ${smokeAttempts} attempt(s): ${lastError instanceof Error ? lastError.message : String(lastError)}`);
    process.exitCode = 1;
  }
}

if (process.argv.includes("--json")) console.log(JSON.stringify(results, null, 2));
