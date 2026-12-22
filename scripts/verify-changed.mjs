#!/usr/bin/env node
/**
 * Run the smallest trustworthy verification set for the current worktree.
 * Route/schema changes always include the Bruno API contract; unrelated
 * documentation or UI-only edits do not pay the cost of the full suite.
 */
import { execFileSync, spawn } from "node:child_process";
import { classifyChangedFiles, missingApiContract } from "./verify-changed-lib.mjs";
import { resolveScriptTestFiles } from "./run-changed-script-tests.mjs";

const root = process.cwd();
const args = new Set(process.argv.slice(2));
const skipApi = args.has("--skip-api");
const stagedOnly = args.has("--staged");

function run(label, command, commandArgs) {
  console.log(`\n━━━ ${label} ━━━\n`);
  execFileSync(command, commandArgs, { cwd: root, stdio: "inherit", env: process.env });
}

function runConcurrent(label, commands) {
  console.log(`\n━━━ ${label} ━━━\n`);
  const children = new Set();
  const stopChildren = () => {
    for (const child of children) {
      try {
        child.kill("SIGTERM");
      } catch {
        // The child may have exited between the failure and cleanup pass.
      }
    }
  };
  return Promise.all(
    commands.map(
      ([command, commandArgs, childLabel]) =>
        new Promise((resolve, reject) => {
          console.log(`[verify-changed] start ${childLabel}`);
          const child = spawn(command, commandArgs, {
            cwd: root,
            env: process.env,
            stdio: "inherit",
            shell: process.platform === "win32",
          });
          children.add(child);
          let settled = false;
          const finish = (error) => {
            if (settled) return;
            settled = true;
            children.delete(child);
            if (error) reject(error);
            else resolve();
          };
          child.once("error", (error) => finish(error));
          child.once("close", (code, signal) => {
            if (settled) return;
            if (code === 0) {
              console.log(`[verify-changed] passed ${childLabel}`);
              finish();
            } else {
              finish(new Error(`${childLabel} failed with ${signal ?? `exit code ${code ?? 1}`}`));
            }
          });
        }),
    ),
  ).catch((error) => {
    stopChildren();
    throw error;
  });
}

function gitLines(commandArgs) {
  return execFileSync("git", commandArgs, { cwd: root, encoding: "utf8" })
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

const files = stagedOnly
  ? gitLines(["diff", "--cached", "--name-only"])
  : [...new Set([
      ...gitLines(["diff", "--name-only"]),
      ...gitLines(["diff", "--cached", "--name-only"]),
      ...gitLines(["ls-files", "--others", "--exclude-standard"]),
    ])];

if (files.length === 0) {
  console.log("[verify-changed] no uncommitted files; nothing to verify");
  process.exit(0);
}

const {
  workerChanged,
  validationChanged,
  stateMatrixChanged,
  databaseChanged,
  webChanged,
  configChanged,
  docsOnly,
} = classifyChangedFiles(files);

if (missingApiContract(files)) {
  console.error(
    "[verify-changed] Worker route/schema changes require a corresponding collections/uvs-api request update.",
  );
  process.exit(1);
}

run("whitespace and merge-marker check (unstaged)", "git", ["diff", "--check"]);
run("whitespace and merge-marker check (staged)", "git", ["diff", "--cached", "--check"]);

if (workerChanged) {
  run("focused Worker unit tests", "pnpm", ["test:backend:worker:changed", "--", ...files]);
  run("Worker typecheck", "pnpm", ["typecheck:backend:worker"]);
}

if (webChanged || configChanged) {
  await runConcurrent("web lint and typecheck", [
    ["pnpm", ["lint"], "web lint"],
    ["pnpm", ["--filter", "web", "typecheck"], "web typecheck"],
  ]);
}

if (webChanged) {
  run("affected web tests", "pnpm", ["test:web:changed", "--", ...files]);
}

if (databaseChanged) {
  run("database boundary", "pnpm", ["check:migration-boundary"]);
  run("database tests", "pnpm", ["--filter", "@universal-music-store/database", "test"]);
}

const apiContractChanged = workerChanged || validationChanged || files.some((file) => file.startsWith("collections/uvs-api/"));
if (apiContractChanged || stateMatrixChanged) {
  if (skipApi) {
    console.warn("[verify-changed] Bruno API and state-matrix verification skipped by --skip-api");
  } else if (stateMatrixChanged) {
    run("Bruno API contract and non-linear state matrix (one managed local Worker)", "pnpm", ["test:api:managed", "--state-matrix"]);
  } else {
    run("Bruno API contract (managed local Worker)", "pnpm", ["test:api:local"]);
  }
}

if (files.some((file) => file.startsWith("scripts/"))) {
  const focusedScriptTests = resolveScriptTestFiles(files, root);
  if (focusedScriptTests) {
    run("focused script tests", "node", ["--test", ...focusedScriptTests]);
  } else {
    run("stress safety", "pnpm", ["test:stress-safety"]);
  }
}

if (docsOnly) console.log("[verify-changed] documentation-only change; runtime suites intentionally skipped");
console.log(`\n[verify-changed] verified ${files.length} changed path${files.length === 1 ? "" : "s"}`);
