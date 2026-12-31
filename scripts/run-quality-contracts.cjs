#!/usr/bin/env node
"use strict";

const { spawn } = require("node:child_process");

const commands = [
  "pnpm run check:admin-api-guard",
  "pnpm run check:admin-openapi",
  "pnpm run check:admin-openapi-source",
  "pnpm run check:api-contract-coverage",
  "pnpm run check:webhook-proxy-boundary",
  "pnpm run check:cms-env-boundary",
  "pnpm run check:cms-build-boundary",
  "pnpm run check:cms-topology",
  "pnpm run check:local-worker-tenant",
  "pnpm run backend:worker:config-preflight",
  "pnpm run test:local-env",
  "pnpm run check:env-example",
  "pnpm run check:secret-file-permissions",
  "pnpm run check:route-ownership",
  "pnpm run check:route-state",
  "pnpm run check:site-map-runtime",
  "pnpm run check:storefront-client",
  "pnpm run check:migration-boundary",
  "pnpm run check:responsive-contract",
  "pnpm run check:cron-workflow",
  "pnpm run check:worker-deploy-workflow",
  "pnpm run check:inventory-parity-workflow",
  "pnpm exec node --test scripts/storefront-deployment-boundary.test.cjs",
  "pnpm run check:audit-triage",
];

const concurrency = boundedInteger(
  process.env.UVS_CONTRACT_CONCURRENCY,
  4,
  2,
  commands.length,
);
const children = new Set();

function boundedInteger(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : fallback;
}

function runCommand(command) {
  return new Promise((resolve) => {
    console.log(`[contracts] start ${command}`);
    const child = spawn(command, {
      cwd: process.cwd(),
      env: process.env,
      shell: true,
      stdio: "inherit",
    });
    children.add(child);
    let settled = false;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      children.delete(child);
      console.log(`[contracts] exit ${code ?? 1}: ${command}`);
      resolve(code ?? 1);
    };
    child.once("error", () => finish(1));
    child.once("close", finish);
  });
}

async function runPool() {
  let cursor = 0;
  let failed = false;
  async function worker() {
    while (cursor < commands.length) {
      const command = commands[cursor++];
      if ((await runCommand(command)) !== 0) failed = true;
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, commands.length) }, worker));
  return failed ? 1 : 0;
}

function stopChildren(signal) {
  for (const child of children) {
    try {
      child.kill(signal);
    } catch {
      // The child may have exited between the signal and this cleanup pass.
    }
  }
}

process.on("SIGINT", () => stopChildren("SIGINT"));
process.on("SIGTERM", () => stopChildren("SIGTERM"));

console.log(
  `[contracts] running ${commands.length} checks with concurrency=${concurrency}`,
);
runPool()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`[contracts] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
