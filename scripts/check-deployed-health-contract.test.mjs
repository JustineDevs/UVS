import test from 'node:test';
import assert from 'node:assert/strict';
import { runChecks, validateStorefrontSop, validateWorkerReadiness } from './check-deployed-health-contract.mjs';

test('worker readiness requires the app database role', () => {
  assert.deepEqual(
    validateWorkerReadiness({ status: 'ok', databaseRoles: { app: true }, configuration: 'ready', missingConfigurationCount: 0 }, 200, 'https://worker/readyz'),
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
    'https://worker/readyz exposes the legacy Worker readiness contract; redeploy the reviewed Worker before release',
  );
});

test('worker readiness rejects a deployment that is not the reviewed commit', () => {
  assert.match(
    validateWorkerReadiness(
      { status: 'ok', databaseRoles: { app: true }, configuration: 'ready', missingConfigurationCount: 0, deployment: { commitSha: 'old-commit' } },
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
      { status: 'ok', worker: { readyReachable: true }, deployment: { commitSha: 'old-commit' } },
      200,
      'https://storefront/api/health/sop',
      'application/json',
      'reviewed-commit',
    ).join('\n'),
    /running commit old-commit, expected reviewed-commit/,
  );
});

test('live check reports endpoint contract failures without requiring real network access', async () => {
  const responses = new Map([
    ['https://preview/readyz', { status: 200, body: { status: 'ok', databaseRoles: { app: true }, configuration: 'ready', missingConfigurationCount: 0, deployment: { commitSha: 'reviewed-commit' } } }],
    ['https://production/readyz', { status: 200, body: { status: 'ok', databaseRoles: { app: true }, configuration: 'ready', missingConfigurationCount: 0, deployment: { commitSha: 'reviewed-commit' } } }],
    ['https://storefront/api/health/sop', { status: 200, body: { status: 'ok', worker: { healthReachable: true }, deployment: { commitSha: 'old-commit' } } }],
  ]);
  const failures = await runChecks({
    workerPreview: 'https://preview',
    workerProduction: 'https://production',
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
