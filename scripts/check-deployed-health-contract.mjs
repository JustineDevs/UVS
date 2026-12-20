#!/usr/bin/env node

/**
 * Verify that public health endpoints expose the current liveness/readiness
 * contract. This is intentionally an opt-in live check; release-gate remains
 * network-independent so a provider outage cannot hide a source regression.
 */

const DEFAULTS = {
  workerPreview: 'https://uvs-backend-preview.pcg0255.workers.dev',
  workerProduction: 'https://uvs-backend-production.pcg0255.workers.dev',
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

export function validateStorefrontSop(payload, status, url, contentType = "", expectedCommit = "") {
  const failures = [];
  if (status !== 200) failures.push(`${url} returned HTTP ${status}`);
  if (contentType && !contentType.toLowerCase().includes("application/json")) {
    failures.push(`${url} returned ${contentType} instead of the JSON storefront health contract`);
  }
  if (payload?.status !== 'ok') failures.push(`${url} status is not ok`);
  if (payload?.worker?.readyReachable !== true) {
    failures.push(`${url} does not expose worker.readyReachable=true`);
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

async function getJson(url, fetchImpl = fetch) {
  const response = await fetchImpl(url, { headers: { accept: 'application/json' } });
  const contentType = response.headers?.get?.('content-type') ?? '';
  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  return { payload, status: response.status, contentType };
}

async function checkWorker(baseUrl, fetchImpl, expectedCommit) {
  const url = `${normalizeBaseUrl(baseUrl)}/readyz`;
  const result = await getJson(url, fetchImpl);
  return validateWorkerReadiness(result.payload, result.status, url, expectedCommit);
}

async function checkStorefront(baseUrl, fetchImpl, expectedCommit) {
  const url = `${normalizeBaseUrl(baseUrl)}/api/health/sop`;
  const result = await getJson(url, fetchImpl);
  return validateStorefrontSop(result.payload, result.status, url, result.contentType, expectedCommit);
}

export async function runChecks({
  workerPreview = process.env.PUBLIC_WORKER_URL_PREVIEW ?? DEFAULTS.workerPreview,
  workerProduction = process.env.PUBLIC_WORKER_URL_PRODUCTION ?? DEFAULTS.workerProduction,
  storefrontProduction = process.env.STOREFRONT_URL_PRODUCTION ?? DEFAULTS.storefrontProduction,
  expectedStorefrontCommit = process.env.EXPECTED_STOREFRONT_COMMIT ?? process.env.GITHUB_SHA ?? "",
  expectedWorkerCommit = process.env.EXPECTED_WORKER_COMMIT ?? process.env.GITHUB_SHA ?? "",
  fetchImpl = fetch,
} = {}) {
  const failures = [];
  for (const baseUrl of [workerPreview, workerProduction]) {
    try {
      failures.push(...await checkWorker(baseUrl, fetchImpl, expectedWorkerCommit));
    } catch (error) {
      failures.push(`${baseUrl}/readyz request failed: ${error.message}`);
    }
  }
  try {
    failures.push(...await checkStorefront(storefrontProduction, fetchImpl, expectedStorefrontCommit));
  } catch (error) {
    failures.push(`${storefrontProduction}/api/health/sop request failed: ${error.message}`);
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
