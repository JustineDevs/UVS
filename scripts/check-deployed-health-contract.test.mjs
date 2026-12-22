import test from 'node:test';
import assert from 'node:assert/strict';
import { runChecks, validateCatalogContract, validateStorefrontSop, validateWorkerReadiness } from './check-deployed-health-contract.mjs';

const fixtureBypassValue = ['fixture', 'bypass', 'value'].join('-');

test('worker readiness requires the app database role', () => {
  assert.deepEqual(
    validateWorkerReadiness({ status: 'ok', databaseRoles: { app: true }, catalog: { ready: true }, configuration: 'ready', missingConfigurationCount: 0 }, 200, 'https://worker/readyz'),
    [],
  );
  assert.match(
    validateWorkerReadiness({ status: 'ok', databaseRoles: { app: false } }, 200, 'https://worker/readyz').join('\n'),
    /app database is not ready/,
  );
});

test('worker readiness requires complete runtime configuration', () => {
  assert.equal(
    validateWorkerReadiness({
      status: 'ok',
      databaseRoles: { app: true },
      catalog: { ready: true },
      configuration: 'incomplete',
      missingConfigurationCount: 2,
      missingConfiguration: ['PANCAKE_POS_API_KEY', 'SUPABASE_URL'],
    }, 200, 'https://worker/readyz').join('\n'),
    'https://worker/readyz Worker runtime configuration is incomplete: PANCAKE_POS_API_KEY, SUPABASE_URL',
  );
});

test('worker readiness identifies a stale Worker using the legacy contract', () => {
  assert.equal(
    validateWorkerReadiness(
      { status: 'ok', databaseRoles: { app: true } },
      200,
      'https://worker/readyz',
    ).join('\n'),
    'https://worker/readyz POS catalog binding is not ready\nhttps://worker/readyz exposes the legacy Worker readiness contract; redeploy the reviewed Worker before release',
  );
});

test('worker readiness rejects a deployment that is not the reviewed commit', () => {
  assert.match(
    validateWorkerReadiness(
      { status: 'ok', databaseRoles: { app: true }, catalog: { ready: true }, configuration: 'ready', missingConfigurationCount: 0, deployment: { commitSha: 'old-commit' } },
      200,
      'https://worker/readyz',
      'reviewed-commit',
    ).join('\n'),
    /running commit old-commit, expected reviewed-commit/,
  );
});

test('storefront readiness rejects the retired healthReachable contract', () => {
  assert.match(
    validateStorefrontSop({ status: 'ok', worker: { healthReachable: true } }, 200, 'https://storefront/api/health/sop').join('\n'),
    /readyReachable|retired/,
  );
});

test('storefront readiness identifies a legacy HTML host instead of a JSON contract', () => {
  assert.match(
    validateStorefrontSop(undefined, 200, 'https://storefront/api/health/sop', 'text/html').join('\n'),
    /instead of the JSON storefront health contract/,
  );
});

test('storefront readiness rejects a deployment that is not the reviewed commit', () => {
  assert.match(
    validateStorefrontSop(
      { status: 'ok', worker: { readyReachable: true, origin: 'https://worker' }, deployment: { commitSha: 'old-commit' } },
      200,
      'https://storefront/api/health/sop',
      'application/json',
      'reviewed-commit',
    ).join('\n'),
    /running commit old-commit, expected reviewed-commit/,
  );
});

test('storefront readiness rejects a Worker origin crossing the environment boundary', () => {
  assert.match(
    validateStorefrontSop(
      { status: 'ok', worker: { readyReachable: true, origin: 'https://uvs-backend-production.example' }, deployment: { commitSha: 'reviewed-commit' } },
      200,
      'https://preview-storefront/api/health/sop',
      'application/json',
      'reviewed-commit',
      'https://uvs-backend-preview.example',
    ).join('\n'),
    /points at Worker .* expected https:\/\/uvs-backend-preview\.example/,
  );
});

test('catalog readiness requires a configured products array', () => {
  assert.deepEqual(validateCatalogContract({ products: [{ id: 'p1' }] }, 200, 'https://worker/store/pancake/catalog?limit=1'), []);
  assert.match(validateCatalogContract({ error: 'pancake_catalog_not_configured' }, 503, 'https://worker/store/pancake/catalog?limit=1').join('\n'), /returned HTTP 503|products\[\]/);
  assert.match(validateCatalogContract({ products: [] }, 200, 'https://worker/store/pancake/catalog?limit=1', true).join('\n'), /no products/);
});

test('live check reports endpoint contract failures without requiring real network access', async () => {
  const responses = new Map([
    ['https://preview/readyz', { status: 200, body: { status: 'ok', databaseRoles: { app: true }, catalog: { ready: true }, configuration: 'ready', missingConfigurationCount: 0, deployment: { commitSha: 'reviewed-commit' } } }],
    ['https://production/readyz', { status: 200, body: { status: 'ok', databaseRoles: { app: true }, catalog: { ready: true }, configuration: 'ready', missingConfigurationCount: 0, deployment: { commitSha: 'reviewed-commit' } } }],
    ['https://preview/store/pancake/catalog?limit=1', { status: 200, body: { products: [{ id: 'p1' }] } }],
    ['https://production/store/pancake/catalog?limit=1', { status: 200, body: { products: [{ id: 'p1' }] } }],
    ['https://preview-storefront/api/health/sop', { status: 200, body: { status: 'ok', worker: { readyReachable: true, origin: 'https://preview' }, deployment: { commitSha: 'reviewed-commit' } } }],
    ['https://storefront/api/health/sop', { status: 200, body: { status: 'ok', worker: { healthReachable: true }, deployment: { commitSha: 'old-commit' } } }],
  ]);
  const failures = await runChecks({
    workerPreview: 'https://preview',
    workerProduction: 'https://production',
    storefrontPreview: 'https://preview-storefront',
    storefrontProduction: 'https://storefront',
    expectedStorefrontCommit: 'reviewed-commit',
    expectedWorkerCommit: 'reviewed-commit',
    fetchImpl: async (url) => {
      const response = responses.get(url);
      return { status: response.status, json: async () => response.body };
    },
  });
  assert.ok(failures.some((failure) => failure.includes('retired worker.healthReachable')));
});

test('live check can target only the deployed environment being released', async () => {
  const requested = [];
  const response = { status: 200, json: async () => ({ status: 'ok', databaseRoles: { app: true }, catalog: { ready: true }, configuration: 'ready', missingConfigurationCount: 0, worker: { readyReachable: true, origin: 'https://preview' }, deployment: { commitSha: 'reviewed-commit' }, products: [{ id: 'p1' }] }) };
  const failures = await runChecks({
    scope: 'preview',
    workerPreview: 'https://preview',
    workerProduction: 'https://production',
    storefrontPreview: 'https://preview-storefront',
    storefrontProduction: 'https://production-storefront',
    expectedStorefrontCommit: 'reviewed-commit',
    expectedWorkerCommit: 'reviewed-commit',
    fetchImpl: async (url) => { requested.push(url); return response; },
  });
  assert.deepEqual(failures, []);
  assert.deepEqual(requested, [
    'https://preview/readyz',
    'https://preview/store/pancake/catalog?limit=1',
    'https://preview-storefront/api/health/sop',
  ]);
});

test('live check can include the dedicated sandbox Worker without checking a Storefront', async () => {
  const requested = [];
  const response = { status: 200, json: async () => ({ status: 'ok', databaseRoles: { app: true }, catalog: { ready: true }, configuration: 'ready', missingConfigurationCount: 0, worker: { readyReachable: true, origin: 'https://preview' }, deployment: { commitSha: 'reviewed-commit' }, products: [{ id: 'p1' }] }) };
  const failures = await runChecks({
    scope: 'preview',
    includeSandbox: true,
    workerPreview: 'https://preview',
    workerSandbox: 'https://sandbox',
    storefrontPreview: 'https://preview-storefront',
    expectedStorefrontCommit: 'reviewed-commit',
    expectedWorkerCommit: 'reviewed-commit',
    fetchImpl: async (url) => { requested.push(url); return response; },
  });
  assert.deepEqual(failures, []);
  assert.deepEqual(requested, [
    'https://preview/readyz',
    'https://preview/store/pancake/catalog?limit=1',
    'https://sandbox/readyz',
    'https://sandbox/store/pancake/catalog?limit=1',
    'https://preview-storefront/api/health/sop',
  ]);
});

test('live check uses the Vercel protection bypass only as a request header', async () => {
  const headersSeen = [];
  const response = { status: 200, json: async () => ({ status: 'ok', databaseRoles: { app: true }, catalog: { ready: true }, configuration: 'ready', missingConfigurationCount: 0, worker: { readyReachable: true, origin: 'https://preview' }, deployment: { commitSha: 'reviewed-commit' }, products: [{ id: 'p1' }] }) };
  const failures = await runChecks({
    scope: 'preview',
    workerPreview: 'https://preview',
    storefrontPreview: 'https://preview-storefront',
    expectedStorefrontCommit: 'reviewed-commit',
    expectedWorkerCommit: 'reviewed-commit',
    requireCatalogProducts: true,
    vercelProtectionBypass: fixtureBypassValue,
    fetchImpl: async (url, options) => { if (url.includes('storefront')) headersSeen.push(options.headers); return response; },
  });
  assert.deepEqual(failures, []);
  assert.deepEqual(headersSeen, [{ accept: 'application/json', 'x-vercel-protection-bypass': fixtureBypassValue }]);
});
