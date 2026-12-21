import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  hasExternalCheckBeforeMigration,
  missingDeploymentGuards,
  missingWorkflowSecrets,
} from "./check-worker-deploy-workflow.mjs";

test("Worker deploy workflow maps and synchronizes every runtime secret", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.deepEqual(missingWorkflowSecrets(source), []);
});

test("Worker deploy workflow contract reports missing synchronization", () => {
  const source = `
      - name: Synchronize Worker runtime secrets
        env:
          AUTH_SECRET: \${{ secrets.AUTH_SECRET }}
        run: printf '%s' "\${AUTH_SECRET}" | wrangler secret put AUTH_SECRET
      - name: Verify Worker secret inventory
  `;
  assert.deepEqual(
    missingWorkflowSecrets(source, ["AUTH_SECRET", "JWT_SECRET"]),
    ["JWT_SECRET"],
  );
});

test("Worker deploy workflow enforces branch and release-gate safety", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.deepEqual(missingDeploymentGuards(source), []);
});

test("Worker deploy workflow promotes only the protected branches automatically", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.match(source, /push:\n\s+branches:\n\s+- dev\n\s+- main/);
  assert.match(source, /elif \[ \"\$REF_NAME\" = \"main\" \]; then/);
  assert.match(source, /elif \[ \"\$REF_NAME\" = \"dev\" \]; then/);
});

test("Worker deploy workflow rejects an injected or unknown dispatch target", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.match(source, /case \"\$target\" in/);
  assert.match(source, /preview\|production\)/);
  assert.match(source, /Unknown Worker deployment target: \$target/);
});

test("Worker deploy workflow maps each branch to its isolated Worker environment", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.match(source, /wrangler deploy --env dev --var DEPLOYMENT_COMMIT_SHA:\$\{\{ github\.sha \}\}/);
  assert.match(source, /wrangler deploy --env production/);
  assert.match(source, /uvs-backend-preview.*uvs-backend-production/);
});

test("Worker deploy workflow validates external integrations before migration", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.equal(hasExternalCheckBeforeMigration(source), true);
});

test("Worker deploy does not run browser E2E without an isolated local database", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.doesNotMatch(source, /pnpm release-gate --include-e2e/);
  assert.match(source, /pnpm release-gate --no-report/);
});

test("Worker deploy workflow contract detects migration before external validation", () => {
  assert.equal(
    hasExternalCheckBeforeMigration(
      "- name: Apply and verify Worker database schema\n- name: Verify production external integrations",
    ),
    false,
  );
});

test("Worker deploy workflow contract reports missing deployment guards", () => {
  assert.deepEqual(missingDeploymentGuards("- name: Run release gate"), [
    "  push:\n    branches:\n      - dev\n      - main",
    "  workflow_dispatch:",
    "resolve-target:",
    "EVENT_NAME: ${{ github.event_name }}",
    'elif [ "$REF_NAME" = "main" ]; then',
    'elif [ "$REF_NAME" = "dev" ]; then',
    'case "$target" in',
    'preview|production)',
    'Unknown Worker deployment target: $target',
    "needs: resolve-target",
    "environment: ${{ needs.resolve-target.outputs.target }}",
    "- name: Validate deployment branch",
    "DEPLOY_TARGET: ${{ needs.resolve-target.outputs.target }}",
    "REF_NAME: ${{ github.ref_name }}",
    "Production Worker deployments must run from main",
    "Preview Worker deployments must run from dev",
    "run: pnpm exec wrangler deploy --env dev --var DEPLOYMENT_COMMIT_SHA:${{ github.sha }}",
    "pnpm exec wrangler deploy --env production",
    "worker_name=\"${{ needs.resolve-target.outputs.target == 'preview' && 'uvs-backend-preview' || 'uvs-backend-production' }}\"",
    "run: pnpm release-gate --no-report",
    "- name: Prime and verify deployed catalog",
    "/internal/cron/pancake-catalog-reconcile",
    "Deployed Worker did not become catalog-ready after reconciliation.",
    'EXPECTED_STOREFRONT_COMMIT: ""',
    "UVS_EXPECTED_WORKER_COMMIT: ${{ github.sha }}",
  ]);
});
