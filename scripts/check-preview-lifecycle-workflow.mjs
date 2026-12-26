#!/usr/bin/env node

import { readFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/pancake-preview-lifecycle-smoke.yml", "utf8");
const required = [
  "workflow_dispatch:",
  "group: uvs-preview-pos-mutating-smoke",
  "cancel-in-progress: false",
  "if: github.ref == 'refs/heads/dev'",
  "environment: preview",
  "APP_ENV: dev",
  "DEFAULT_ORGANIZATION_ID: uvs-preview",
  'PANCAKE_SHOP_ID: "1943092442"',
  'PANCAKE_ORDER_CREATION_ENABLED: "false"',
  "UVS_STRESS_PROFILE: sandbox-mutation",
  'UVS_PREVIEW_SMOKE_ALLOW_MUTATION: "1"',
  "PANCAKE_POS_API_URL: https://pos.pages.fm/api/v1",
  "UVS_STRESS_CRON_SECRET: ${{ secrets.CRON_SECRET }}",
  "secrets.PANCAKE_POS_API_KEY",
  "PANCAKE_PREVIEW_WAREHOUSE_ID: ${{ vars.PANCAKE_PREVIEW_WAREHOUSE_ID }}",
  "run: pnpm smoke:pancake:preview:lifecycle",
];
const forbidden = ["schedule:", "430189493", "production", "main", "PANCAKE_ORDER_CREATION_ENABLED: \"true\""];
const missing = required.filter((fragment) => !workflow.includes(fragment));
const presentForbidden = forbidden.filter((fragment) => workflow.includes(fragment));
if (missing.length || presentForbidden.length) {
  console.error(JSON.stringify({ ok: false, missing, forbidden: presentForbidden }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, workflow: "preview-only-manual", cleanup: "hide-and-verify" }));
}
