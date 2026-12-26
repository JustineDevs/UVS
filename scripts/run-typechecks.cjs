#!/usr/bin/env node
"use strict";

const { spawn } = require("node:child_process");

const commands = [
  "pnpm --filter web typecheck",
  "pnpm exec tsc --noEmit --pretty false -p workers/backend/tsconfig.json",
  "pnpm --filter @universal-music-store/resend-mail typecheck",
];

const concurrency = boundedInteger(
  process.env.UVS_TYPECHECK_CONCURRENCY,
  commands.length,
  1,
  commands.length,
);
const children = new Set();

function boundedInteger(value, fallback, min, max) {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : fallback;
}

function runCommand(command) {
  return new Promise((resolve) => {
    console.log(`[typecheck] start ${command}`);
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
      console.log(`[typecheck] exit ${code ?? 1}: ${command}`);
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
  await Promise.all(
    Array.from({ length: Math.min(concurrency, commands.length) }, worker),
  );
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
  `[typecheck] running ${commands.length} independent checks with concurrency=${concurrency}`,
);
runPool()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(
      `[typecheck] ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  });
