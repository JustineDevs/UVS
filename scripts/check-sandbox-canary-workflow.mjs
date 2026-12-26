#!/usr/bin/env node

import { readFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/pancake-sandbox-commerce-canary.yml", "utf8");
const runner = readFileSync("scripts/pancake-sandbox-commerce-canary.mjs", "utf8");
const requiredWorkflow = [
  "workflow_run:",
  "workflows:\n      - pancake-sandbox-worker-deploy",
  "types:\n      - completed",
  "workflow_dispatch:",
  "group: uvs-preview-pos-mutating-smoke",
  "cancel-in-progress: false",
  "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/dev'",
  "github.event_name == 'workflow_run'",
  "github.event.workflow_run.conclusion == 'success'",
  "github.event.workflow_run.head_branch == 'dev'",
  "github.event.workflow_run.head_sha || github.sha",
  "environment: preview-sandbox",
  "APP_ENV: dev",
  "DEFAULT_ORGANIZATION_ID: uvs-preview",
  'PANCAKE_SHOP_ID: "1943092442"',
  'PANCAKE_ORDER_CREATION_ENABLED: "true"',
  "UVS_STRESS_SANDBOX_ORGANIZATION_ID: uvs-preview",
  'UVS_STRESS_SANDBOX_SHOP_ID: "1943092442"',
  "UVS_STRESS_PROFILE: sandbox-mutation",
  'UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1"',
  'UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1"',
  "UVS_STRESS_WORKER_ORIGIN: https://uvs-backend-preview-sandbox.pcg0255.workers.dev",
  "secrets.INTERNAL_API_KEY",
  "secrets.UVS_STRESS_SANDBOX_PERMIT",
  "PANCAKE_POS_API_URL: https://pos.pages.fm/api/v1",
  "secrets.PANCAKE_POS_API_KEY",
  "run: node scripts/pancake-sandbox-commerce-canary.mjs",
];
const requiredRunner = [
  'process.env.APP_ENV !== "dev"',
  'process.env.UVS_STRESS_PROFILE !== "sandbox-mutation"',
  'process.env.UVS_STRESS_ALLOW_EXTERNAL_MUTATION !== "1"',
  'process.env.DEFAULT_ORGANIZATION_ID !== PREVIEW_TENANT',
  'process.env.PANCAKE_SHOP_ID !== PREVIEW_SHOP',
  'process.env.UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED !== "1"',
  'process.env.PANCAKE_ORDER_CREATION_ENABLED !== "true"',
  'process.env.UVS_STRESS_WORKER_ORIGIN || ""',
  'worker !== SANDBOX_WORKER',
  'canary_worker_readiness',
  'verifyProviderFulfillmentHeld',
  'pancake_provider_auto_fulfillment_not_disabled',
  'providerFulfillment',
  'readiness?.configuration !== "ready"',
  'readiness?.catalog?.ready !== true',
  'value.logisticsMode !== "held"',
  'value.fulfillmentEnabled !== false',
  'paymentMethod: "gateway"',
  'gatewayMethod: "qrph"',
  'canary_idempotency_retry_created_different_order',
  'retry: "same_order_and_checkout"',
  'canary_changed_payload_retry_was_not_rejected',
  'changedRetry: "409_idempotency_key_reused"',
];
const forbidden = ["uvs-production", "430189493", "refs/heads/main", "api.hit-pay.com", "uvs-backend-preview.pcg0255.workers.dev"];
const missing = [...requiredWorkflow.filter((fragment) => !workflow.includes(fragment)), ...requiredRunner.filter((fragment) => !runner.includes(fragment))];
const presentForbidden = forbidden.filter((fragment) => workflow.includes(fragment) || runner.includes(fragment));
if (missing.length || presentForbidden.length) {
  console.error(JSON.stringify({ ok: false, missing, forbidden: presentForbidden }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, maxOrders: 1, payment: "sandbox_gateway", logistics: "held", productionReferences: 0 }));
}
