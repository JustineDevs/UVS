#!/usr/bin/env node

import { readFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/pancake-preview-fixtures.yml", "utf8");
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
  'UVS_STRESS_PROFILE: sandbox-mutation',
  'UVS_PREVIEW_SMOKE_ALLOW_MUTATION: "1"',
  'UVS_PREVIEW_SMOKE_PERSIST: "1"',
  'UVS_PREVIEW_SMOKE_PRODUCT_COUNT: "100"',
  'UVS_PREVIEW_SMOKE_VARIATIONS_PER_PRODUCT: "5"',
  "PANCAKE_POS_API_URL: https://pos.pages.fm/api/v1",
  "secrets.PANCAKE_PREVIEW_API_KEY",
  "secrets.STOREFRONT_PREVIEW_CRON_SECRET",
  "vars.PANCAKE_PREVIEW_WAREHOUSE_ID",
  "run: pnpm smoke:pancake:preview:lifecycle",
];
const forbidden = ["430189493", "uvs-production", "main", "schedule:"];
const missing = required.filter((fragment) => !workflow.includes(fragment));
const presentForbidden = forbidden.filter((fragment) => workflow.includes(fragment));
if (missing.length || presentForbidden.length) {
  console.error(JSON.stringify({ ok: false, missing, forbidden: presentForbidden }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, persistent: true, products: 100, variationsPerProduct: 5, branch: "dev", productionReferences: 0 }));
}
