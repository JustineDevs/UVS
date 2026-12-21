#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { REQUIRED_WORKER_SECRETS } from "./check-worker-secrets.mjs";

const workflowPath = ".github/workflows/worker-deploy.yml";

export function missingWorkflowSecrets(
  source,
  required = REQUIRED_WORKER_SECRETS,
) {
  const syncStart = source.indexOf(
    "- name: Synchronize Worker runtime secrets",
  );
  const inventoryStart = source.indexOf(
    "- name: Verify Worker secret inventory",
    syncStart,
  );
  const syncBlock =
    syncStart >= 0 && inventoryStart >= 0
      ? source.slice(syncStart, inventoryStart)
      : "";
  return required.filter((name) => {
    const githubMapping = name + ": ${{ secrets." + name + " }}";
    return !source.includes(githubMapping) || !syncBlock.includes(name);
  });
}

export function missingDeploymentGuards(source) {
  const requiredFragments = [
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
    "- name: Run release gate",
    "run: pnpm release-gate --include-e2e --no-report",
    "- name: Prime and verify deployed catalog",
    "/internal/cron/pancake-catalog-reconcile",
    "Deployed Worker did not become catalog-ready after reconciliation.",
    'EXPECTED_STOREFRONT_COMMIT: ""',
    "UVS_EXPECTED_WORKER_COMMIT: ${{ github.sha }}",
  ];
  return requiredFragments.filter((fragment) => !source.includes(fragment));
}

export function hasExternalCheckBeforeMigration(source) {
  const externalCheck = source.indexOf(
    "- name: Verify production external integrations",
  );
  const migration = source.indexOf(
    "- name: Apply and verify Worker database schema",
  );
  return externalCheck >= 0 && migration >= 0 && externalCheck < migration;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let source;
  try {
    source = readFileSync(workflowPath, "utf8");
  } catch {
    console.error(`[worker-deploy-workflow] Could not read ${workflowPath}`);
    process.exitCode = 1;
  }
  if (source) {
    const missing = missingWorkflowSecrets(source);
    const missingGuards = missingDeploymentGuards(source);
    if (!hasExternalCheckBeforeMigration(source)) {
      missingGuards.push(
        "production external integration check must run before database migration",
      );
    }
    if (missing.length > 0 || missingGuards.length > 0) {
      if (missing.length > 0)
        console.error(
          `[worker-deploy-workflow] runtime secrets are not mapped and synchronized: ${missing.join(", ")}`,
        );
      if (missingGuards.length > 0)
        console.error(
          `[worker-deploy-workflow] deployment safety guards are missing: ${missingGuards.join(", ")}`,
        );
      process.exitCode = 1;
    } else {
      console.log(
        "[worker-deploy-workflow] runtime secret mappings and synchronization are complete.",
      );
    }
  }
}
