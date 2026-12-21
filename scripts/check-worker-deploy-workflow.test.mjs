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

test("Worker deploy workflow validates external integrations before migration", () => {
  const source = readFileSync(".github/workflows/worker-deploy.yml", "utf8");
  assert.equal(hasExternalCheckBeforeMigration(source), true);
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
    "needs: resolve-target",
    "environment: ${{ needs.resolve-target.outputs.target }}",
    "- name: Validate deployment branch",
    "DEPLOY_TARGET: ${{ needs.resolve-target.outputs.target }}",
    "REF_NAME: ${{ github.ref_name }}",
    "Production Worker deployments must run from main",
    "Preview Worker deployments must run from dev",
    "run: pnpm release-gate --include-e2e --no-report",
    "- name: Prime and verify deployed catalog",
    "/internal/cron/pancake-catalog-reconcile",
    "Deployed Worker did not become catalog-ready after reconciliation.",
    "EXPECTED_STOREFRONT_COMMIT: ${{ github.sha }}",
    "UVS_EXPECTED_WORKER_COMMIT: ${{ github.sha }}",
  ]);
});
