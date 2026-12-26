#!/usr/bin/env node

/**
 * Verify that public health endpoints expose the current liveness/readiness
 * contract. This is intentionally an opt-in live check; release-gate remains
 * network-independent so a provider outage cannot hide a source regression.
 */

const DEFAULTS = {
  workerPreview: 'https://uvs-backend-preview.pcg0255.workers.dev',
  workerSandbox: 'https://uvs-backend-preview-sandbox.pcg0255.workers.dev',
  workerProduction: 'https://uvs-backend-production.pcg0255.workers.dev',
  storefrontPreview: 'https://preview.uvmusicstore.shop',
  storefrontProduction: 'https://uvmusicstore.shop',
};

function normalizeBaseUrl(value) {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

export function validateWorkerReadiness(payload, status, url, expectedCommit = "") {
  const failures = [];
  if (status !== 200) failures.push(`${url} returned HTTP ${status}`);
  if (payload?.status !== 'ok') failures.push(`${url} status is not ok`);
  if (payload?.databaseRoles?.app !== true) failures.push(`${url} app database is not ready`);
  if (payload?.catalog?.ready !== true) failures.push(`${url} POS catalog binding is not ready`);
  const hasCurrentReadinessContract = Object.hasOwn(payload ?? {}, 'configuration')
    && Object.hasOwn(payload ?? {}, 'missingConfigurationCount');
  if (!hasCurrentReadinessContract) {
    failures.push(`${url} exposes the legacy Worker readiness contract; redeploy the reviewed Worker before release`);
  } else if (payload.configuration !== 'ready' || payload.missingConfigurationCount !== 0) {
    const missing = Array.isArray(payload?.missingConfiguration) && payload.missingConfiguration.length > 0
      ? `: ${payload.missingConfiguration.join(', ')}`
      : '';
    failures.push(`${url} Worker runtime configuration is incomplete${missing}`);
  }
  if (expectedCommit && payload?.deployment?.commitSha !== expectedCommit) {
    failures.push(
      `${url} is running commit ${payload?.deployment?.commitSha ?? 'unknown'}, expected ${expectedCommit}`,
    );
  }
  return failures;
}

export function validateStorefrontSop(payload, status, url, contentType = "", expectedCommit = "", expectedWorkerOrigin = "") {
  const failures = [];
  if (status !== 200) failures.push(`${url} returned HTTP ${status}`);
  if (contentType && !contentType.toLowerCase().includes("application/json")) {
    failures.push(`${url} returned ${contentType} instead of the JSON storefront health contract`);
  }
  if (payload?.status !== 'ok') failures.push(`${url} status is not ok`);
  if (payload?.worker?.readyReachable !== true) {
    failures.push(`${url} does not expose worker.readyReachable=true`);
  }
  if (!payload?.worker?.origin) {
    failures.push(`${url} does not expose the configured Worker origin`);
  } else if (expectedWorkerOrigin && payload.worker.origin !== expectedWorkerOrigin) {
    failures.push(`${url} points at Worker ${payload.worker.origin}, expected ${expectedWorkerOrigin}`);
  }
  if (!payload?.deployment?.commitSha || payload.deployment.commitSha === 'unknown') {
    failures.push(`${url} does not expose a deployed commit SHA`);
  }
  if (expectedCommit && payload?.deployment?.commitSha !== expectedCommit) {
    failures.push(
      `${url} is running commit ${payload?.deployment?.commitSha ?? 'unknown'}, expected ${expectedCommit}`,
    );
  }
  if (Object.hasOwn(payload?.worker ?? {}, 'healthReachable')) {
    failures.push(`${url} still exposes the retired worker.healthReachable field`);
  }
  return failures;
}

export function validateCatalogContract(payload, status, url, requireProducts = false) {
  const failures = [];
  if (status !== 200) failures.push(`${url} returned HTTP ${status}`);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    failures.push(`${url} did not return a JSON object`);
    return failures;
  }
  if (!Array.isArray(payload.products)) failures.push(`${url} did not return products[]`);
  if (requireProducts && Array.isArray(payload.products) && payload.products.length === 0) {
    failures.push(`${url} returned no products while catalog products are required`);
  }
  return failures;
}

async function getJson(url, fetchImpl = fetch, protectionBypass = '') {
  const headers = { accept: 'application/json' };
  if (protectionBypass) headers['x-vercel-protection-bypass'] = protectionBypass;
  const response = await fetchImpl(url, { headers });
  const contentType = response.headers?.get?.('content-type') ?? '';
  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  return { payload, status: response.status, contentType };
}

async function checkWorker(baseUrl, fetchImpl, expectedCommit, requireCatalogProducts) {
  const url = `${normalizeBaseUrl(baseUrl)}/readyz`;
  const result = await getJson(url, fetchImpl);
  const failures = validateWorkerReadiness(result.payload, result.status, url, expectedCommit);
  const catalogUrl = `${normalizeBaseUrl(baseUrl)}/store/pancake/catalog?limit=1`;
  try {
    const catalog = await getJson(catalogUrl, fetchImpl);
    failures.push(...validateCatalogContract(catalog.payload, catalog.status, catalogUrl, requireCatalogProducts));
  } catch (error) {
    failures.push(`${catalogUrl} request failed: ${error.message}`);
  }
  return failures;
}

async function checkStorefront(baseUrl, fetchImpl, expectedCommit, protectionBypass, expectedWorkerOrigin) {
  const url = `${normalizeBaseUrl(baseUrl)}/api/health/sop`;
  const result = await getJson(url, fetchImpl, protectionBypass);
  return validateStorefrontSop(result.payload, result.status, url, result.contentType, expectedCommit, expectedWorkerOrigin);
}

async function checkWithRetry(check, attempts, delayMs) {
  let failures = [];
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    failures = await check();
    if (failures.length === 0 || attempt === attempts) return failures;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return failures;
}

export async function runChecks({
  workerPreview = process.env.PUBLIC_WORKER_URL_PREVIEW ?? DEFAULTS.workerPreview,
  workerSandbox = process.env.PUBLIC_WORKER_URL_SANDBOX ?? DEFAULTS.workerSandbox,
  workerProduction = process.env.PUBLIC_WORKER_URL_PRODUCTION ?? DEFAULTS.workerProduction,
  storefrontPreview = process.env.STOREFRONT_URL_PREVIEW ?? DEFAULTS.storefrontPreview,
  storefrontProduction = process.env.STOREFRONT_URL_PRODUCTION ?? DEFAULTS.storefrontProduction,
  expectedStorefrontCommit = process.env.EXPECTED_STOREFRONT_COMMIT ?? process.env.GITHUB_SHA ?? "",
  expectedWorkerCommit = process.env.EXPECTED_WORKER_COMMIT ?? process.env.GITHUB_SHA ?? "",
  requireCatalogProducts = process.env.UVS_REQUIRE_CATALOG_PRODUCTS === "1",
  includeSandbox = process.env.UVS_HEALTH_INCLUDE_SANDBOX === "1",
  vercelProtectionBypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() ?? '',
  scope = process.env.UVS_HEALTH_SCOPE ?? 'all',
  propagationAttempts = Number(process.env.UVS_HEALTH_PROPAGATION_ATTEMPTS ?? 1),
  propagationDelayMs = Number(process.env.UVS_HEALTH_PROPAGATION_DELAY_MS ?? 5000),
  fetchImpl = fetch,
} = {}) {
  if (!['all', 'preview', 'production'].includes(scope)) throw new Error(`UVS_HEALTH_SCOPE must be all, preview, or production: ${scope}`);
  if (!Number.isInteger(propagationAttempts) || propagationAttempts < 1 || propagationAttempts > 12) {
    throw new Error('UVS_HEALTH_PROPAGATION_ATTEMPTS must be an integer from 1 to 12');
  }
  if (!Number.isInteger(propagationDelayMs) || propagationDelayMs < 0 || propagationDelayMs > 30_000) {
    throw new Error('UVS_HEALTH_PROPAGATION_DELAY_MS must be an integer from 0 to 30000');
  }
  const failures = [];
  const workers = scope === 'preview' ? [workerPreview] : scope === 'production' ? [workerProduction] : [workerPreview, workerProduction];
  if (includeSandbox) workers.push(workerSandbox);
  const storefronts = scope === 'preview' ? [storefrontPreview] : scope === 'production' ? [storefrontProduction] : [storefrontPreview, storefrontProduction];
  for (const baseUrl of workers) {
    try {
      failures.push(...await checkWithRetry(
        () => checkWorker(baseUrl, fetchImpl, expectedWorkerCommit, requireCatalogProducts),
        propagationAttempts,
        propagationDelayMs,
      ));
    } catch (error) {
      failures.push(`${baseUrl}/readyz request failed: ${error.message}`);
    }
  }
  const storefrontWorkerOrigins = scope === 'preview'
    ? [new URL(workerPreview).origin]
    : scope === 'production'
      ? [new URL(workerProduction).origin]
      : [new URL(workerPreview).origin, new URL(workerProduction).origin];
  for (const [index, baseUrl] of storefronts.entries()) {
    try {
      failures.push(...await checkWithRetry(
        () => checkStorefront(baseUrl, fetchImpl, expectedStorefrontCommit, vercelProtectionBypass, storefrontWorkerOrigins[index]),
        propagationAttempts,
        propagationDelayMs,
      ));
    } catch (error) {
      failures.push(`${baseUrl}/api/health/sop request failed: ${error.message}`);
    }
  }
  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = await runChecks();
  if (failures.length > 0) {
    console.error('Deployed health contract check failed:');
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log('Deployed health contract check passed.');
  }
}
