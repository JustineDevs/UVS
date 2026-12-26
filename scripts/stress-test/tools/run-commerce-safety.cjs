#!/usr/bin/env node

const path = require("path");
const { spawnSync } = require("child_process");
const { resolveStressProfile } = require("./stress-profile.cjs");

const root = path.resolve(__dirname, "..", "..");
const requestedProfile = process.env.UVS_STRESS_PROFILE || "local-simulated";
const env = {
  ...process.env,
  UVS_STRESS_PROFILE: requestedProfile,
  UVS_STRESS_STOREFRONT_ORIGIN: process.env.UVS_STRESS_STOREFRONT_ORIGIN || "http://127.0.0.1:3000",
  UVS_STRESS_WORKER_ORIGIN: process.env.UVS_STRESS_WORKER_ORIGIN || "http://127.0.0.1:8787",
  PANCAKE_ORDER_CREATION_ENABLED: requestedProfile === "sandbox-mutation" ? "true" : "false",
};

let context;
try {
  context = resolveStressProfile(env);
} catch (error) {
  console.error(`[commerce-safety] refused: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}

console.log(`[commerce-safety] profile=${context.profile} externalMutation=${context.allowExternalMutation} orderCreation=${context.orderCreationEnabled}`);
if (context.profile === "sandbox-mutation") {
  console.log("[commerce-safety] sandbox mutation is explicitly enabled; only run against a confirmed disposable POS/logistics sandbox with fulfillment held or sandboxed.");
}

const tests = [
  "workers/backend/src/external-mutation-safety.test.ts",
  "workers/backend/src/runtime-readiness.test.ts",
  "workers/backend/src/index.test.ts",
  "workers/backend/src/pancake-catalog.test.ts",
  "workers/backend/src/pancake-order.test.ts",
  "workers/backend/src/pancake-payment-attempts.test.ts",
  "workers/backend/src/pancake-order-projection.test.ts",
  "workers/backend/src/pancake-order-saga.test.ts",
  "workers/backend/src/webhooks.test.ts",
  "workers/backend/src/gateway-webhooks.test.ts",
  "workers/backend/src/payment-outbox.test.ts",
  "workers/backend/src/payment-settlement-reconciliation.test.ts",
  "workers/backend/src/cod-cash-reconciliation.test.ts",
  "workers/backend/src/courier-telemetry.test.ts",
  "workers/backend/src/inventory.test.ts",
  "workers/backend/src/resend.test.ts",
  "workers/backend/src/cart-abandonment.test.ts",
  "workers/backend/src/stress-commerce.test.ts",
  "workers/backend/src/commerce-hard-stress.test.ts",
];
const result = spawnSync("pnpm", ["exec", "tsx", "--test", ...tests], {
  cwd: root,
  env,
  stdio: "inherit",
  shell: true,
});
process.exit(result.status ?? 1);
