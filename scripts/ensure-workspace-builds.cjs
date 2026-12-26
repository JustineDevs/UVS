#!/usr/bin/env node
"use strict";

const { existsSync, readFileSync, readdirSync, statSync } = require("node:fs");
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
    moduleFormat: "esm",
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

function outputMatchesContract(required) {
  if (!existsSync(required.output)) return false;
  if (required.moduleFormat !== "esm") return true;

  const output = readFileSync(required.output, "utf8");
  return /\bexport\b/.test(output) && !/Object\.defineProperty\(exports/.test(output);
}

function requiredPackageNeedsBuild(required) {
  const outputMtime = existsSync(required.output)
    ? statSync(required.output).mtimeMs
    : 0;
  const inputMtime = Math.max(...required.inputs.map(latestInputMtime));
  return outputMtime <= inputMtime || !outputMatchesContract(required);
}

function ensureWorkspaceBuilds(packages = requiredPackages) {
  for (const required of packages) {
    if (!requiredPackageNeedsBuild(required)) continue;

    const outputExists = existsSync(required.output);
    const reason = outputExists ? "stale or incompatible" : "missing";
    if (process.env.UVS_READ_ONLY_WORKSPACE === "1") {
      console.error(
        `[workspace] Cannot build ${required.name} in read-only workspace mode (${reason} output). ` +
          "Stop the dev session or refresh the package output before running this command.",
      );
      return 1;
    }
    console.error(`[workspace] Building ${reason} package output: ${required.name}`);
    const result = spawnSync("pnpm", ["--filter", required.name, "build"], {
      cwd: root,
      env: process.env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

module.exports = { ensureWorkspaceBuilds, outputMatchesContract, requiredPackageNeedsBuild };

if (require.main === module) {
  process.exit(ensureWorkspaceBuilds());
}
