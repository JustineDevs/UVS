#!/usr/bin/env node
"use strict";

const { existsSync, readdirSync, statSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { spawnSync } = require("node:child_process");

const root = resolve(__dirname, "..");
const requiredPackages = [
  {
    name: "@universal-music-store/platform-data",
    output: join(root, "packages", "platform-data", "dist", "index.js"),
    inputs: [
      join(root, "packages", "platform-data", "src"),
      join(root, "packages", "platform-data", "package.json"),
      join(root, "packages", "platform-data", "tsconfig.build.json"),
    ],
  },
];

function latestInputMtime(path) {
  const stats = statSync(path);
  if (!stats.isDirectory()) return stats.mtimeMs;

  return readdirSync(path, { withFileTypes: true }).reduce(
    (latest, entry) => {
      if (entry.isSymbolicLink()) return latest;
      return Math.max(latest, latestInputMtime(join(path, entry.name)));
    },
    stats.mtimeMs,
  );
}

for (const required of requiredPackages) {
  const outputMtime = existsSync(required.output)
    ? statSync(required.output).mtimeMs
    : 0;
  const inputMtime = Math.max(...required.inputs.map(latestInputMtime));
  if (outputMtime > inputMtime) continue;

  const reason = outputMtime === 0 ? "missing" : "stale";
  if (process.env.UVS_READ_ONLY_WORKSPACE === "1") {
    console.error(
      `[workspace] Cannot build ${required.name} in read-only workspace mode (${reason} output). ` +
        "Stop the dev session or refresh the package output before running this command.",
    );
    process.exit(1);
  }
  console.error(`[workspace] Building ${reason} package output: ${required.name}`);
  const result = spawnSync("pnpm", ["--filter", required.name, "build"], {
    cwd: root,
    env: process.env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
