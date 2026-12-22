#!/usr/bin/env node

import { readFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/pancake-sandbox-worker-deploy.yml", "utf8");
const template = readFileSync("workers/backend/wrangler.preview-sandbox.jsonc", "utf8");
const required = [
  "push:",
  "branches:\n      - dev",
  "workflow_dispatch:",
  "if: github.ref == 'refs/heads/dev'",
  "environment: preview-sandbox",
  "secrets.UVS_SANDBOX_APP_DB_URL",
  "secrets.UVS_SANDBOX_HYPERDRIVE_ID",
  "vars.UVS_SANDBOX_DB_HOST",
  "check-sandbox-database-target.mjs",
  "test -n \"$UVS_SANDBOX_DB_HOST\"",
  "generate-sandbox-worker-config.mjs",
  "UVS_STRESS_SANDBOX_PERMIT",
  "wrangler deploy --config wrangler.preview-sandbox.generated.jsonc",
  "uvs-backend-preview-sandbox.pcg0255.workers.dev/readyz",
  "body.configuration === \"ready\"",
  "body.catalog?.ready === true",
];
const forbidden = [
  "uvs-production",
  "430189493",
  "uvs-backend-production",
  "uvs-backend-preview.pcg0255.workers.dev",
  "UVS_SANDBOX_HYPERDRIVE_ID: 670f984853514e0ea8f61aa4956d2155",
];
const missing = required.filter((fragment) => !workflow.includes(fragment));
const presentForbidden = forbidden.filter((fragment) => workflow.includes(fragment) || template.includes(fragment));
if (missing.length || presentForbidden.length) {
  console.error(JSON.stringify({ ok: false, missing, forbidden: presentForbidden }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, branch: "dev", environment: "preview-sandbox", worker: "uvs-backend-preview-sandbox", requiresDedicatedDatabase: true }));
}
