#!/usr/bin/env node

import { readFileSync } from "node:fs";

const runner = readFileSync("scripts/pancake-preview-lifecycle-smoke.mjs", "utf8");
const required = [
  'UVS_PREVIEW_SMOKE_ALLOW_MUTATION !== "1"',
  'env.APP_ENV !== "dev"',
  'env.DEFAULT_ORGANIZATION_ID !== PREVIEW_TENANT',
  'env.PANCAKE_SHOP_ID !== PREVIEW_SHOP',
  'env.PANCAKE_ORDER_CREATION_ENABLED !== "false"',
  'method: "DELETE"',
  'products/update_hide',
  'UVS_PREVIEW_SMOKE_LOCAL_PROJECTION',
  'pancake-preview-local-projection-smoke.ts',
  'UVS_STRESS_CRON_SECRET',
  'scope=preview-smoke',
  'result.bindings !== 1 || result.enqueued !== 1',
  'CATALOG_READY_ATTEMPTS = 120',
  'response.status === 503',
  'storefront_projection_unavailable_503_after_reconciliation',
  'quantity == null || last.every',
  'last.every(predicate)',
  'ctx.persistent ? null : 0',
  'remainingVisible: remaining.length',
];
const missing = required.filter((fragment) => !runner.includes(fragment));
if (missing.length) {
  console.error(JSON.stringify({ ok: false, missing }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, maxProducts: 100, maxVariationsPerProduct: 5, delete: true, cleanup: "hide-and-verify", reconciliation: ["local-database", "hosted-cron"] }));
}
