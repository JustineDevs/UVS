#!/usr/bin/env node
"use strict";

const { spawn, spawnSync } = require("node:child_process");
const os = require("node:os");
const { acquire, release } = require("./uvs-runtime-lock.cjs");

const setupCommands = [
  "node scripts/stress-test/tools/check-test-runtime.cjs esbuild",
  "node scripts/ensure-workspace-builds.cjs",
];

// These stages are isolated processes and do not write shared build artifacts.
// Keeping them bounded avoids replacing the old serial bottleneck with a
// memory/CPU storm on developer laptops and CI runners.
const parallelCommands = [
  "pnpm --filter @universal-music-store/platform-data test",
  "pnpm --filter @universal-music-store/ui build",
  "pnpm --filter @universal-music-store/validation test",
  "pnpm --filter @universal-music-store/rate-limits test",
  "pnpm --filter @universal-music-store/database test",
  "pnpm --filter @universal-music-store/web exec node scripts/run-all-tests.cjs",
];

const children = new Set();

function boundedInteger(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

function resolveConcurrency(
  configuredValue,
  availableParallelism = os.availableParallelism(),
  stageCount = parallelCommands.length,
) {
  const detectedDefault = Math.min(6, Math.max(2, Math.floor(availableParallelism / 2)));
  const selected = boundedInteger(configuredValue, detectedDefault, 1, stageCount);
  return Math.min(selected, stageCount);
}

const concurrency = resolveConcurrency(process.env.UVS_TEST_CONCURRENCY);

function runSetupCommand(command) {
  const result = spawnSync(command, {
    cwd: process.cwd(),
    env: process.env,
    shell: true,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

function runParallelCommand(command) {
  return new Promise((resolve) => {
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
      resolve(code ?? 1);
    };
    child.once("error", () => finish(1));
    child.once("close", (code) => finish(code));
  });
}

async function runParallel(commandsToRun) {
  let cursor = 0;
  let failed = false;
  async function worker() {
    while (cursor < commandsToRun.length) {
      const command = commandsToRun[cursor++];
      const code = await runParallelCommand(command);
      if (code !== 0) failed = true;
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, commandsToRun.length) }, worker));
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

async function main() {
  let ownsRuntimeLock = false;
  try {
    const lock = acquire("test", {}, { allowExistingModes: ["dev"] });
    ownsRuntimeLock = !lock.shared;
    if (lock.shared) {
      process.env.UVS_READ_ONLY_WORKSPACE = "1";
      console.log("[test] sharing the active dev session in read-only workspace mode");
    }
  } catch (error) {
    console.error(`[test] ${error.message}`);
    process.exit(1);
  }
  if (ownsRuntimeLock) process.on("exit", release);

  for (const command of setupCommands) {
    const code = runSetupCommand(command);
    if (code !== 0) process.exit(code);
  }

  console.log(
    `[test-suite] running ${parallelCommands.length} independent stages with concurrency=${concurrency}`,
  );
  process.exit(await runParallel(parallelCommands));
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { resolveConcurrency };
