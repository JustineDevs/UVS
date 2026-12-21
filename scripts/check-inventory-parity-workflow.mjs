#!/usr/bin/env node

import { readFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/pancake-inventory-parity.yml", "utf8");
const required = [
  "UVS_INVENTORY_PARITY_TARGET: preview",
  "UVS_INVENTORY_PARITY_ALLOW_REMOTE: \"1\"",
  "PANCAKE_ORDER_CREATION_ENABLED: \"false\"",
  "DEFAULT_ORGANIZATION_ID: uvs-preview",
  'PANCAKE_SHOP_ID: "1943092442"',
  "PANCAKE_POS_API_URL: https://pos.pages.fm/api/v1",
  "PANCAKE_POS_API_KEY: ${{ secrets.PANCAKE_PREVIEW_READ_API_KEY }}",
  "UVS_STRESS_WORKER_ORIGIN: https://uvs-backend-preview.pcg0255.workers.dev",
  "run: pnpm exec node scripts/check-pancake-inventory-parity.mjs",
];
const missing = required.filter((fragment) => !workflow.includes(fragment));
const mutationFragments = [
  "UVS_STRESS_ALLOW_EXTERNAL_MUTATION",
  "UVS_PREVIEW_SMOKE_ALLOW_MUTATION",
  "PANCAKE_ORDER_CREATION_ENABLED: \"true\"",
  "method: POST",
  "method: PUT",
  "method: DELETE",
  "products/update_hide",
  "variations/update_quantity",
];
const mutationLeaks = mutationFragments.filter((fragment) => workflow.includes(fragment));
if (mutationLeaks.length) missing.push(`mutation_capability:${mutationLeaks.join(",")}`);
if (missing.length) {
  console.error(`[inventory-parity-workflow] missing safety fragments: ${missing.join(", ")}`);
  process.exitCode = 1;
} else {
  console.log("[inventory-parity-workflow] preview-only read-only parity workflow is guarded.");
}
