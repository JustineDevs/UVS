#!/usr/bin/env node
/**
 * Run the smallest trustworthy verification set for the current worktree.
 * Route/schema changes always include the Bruno API contract; unrelated
 * documentation or UI-only edits do not pay the cost of the full suite.
 */
import { execFileSync } from "node:child_process";

const root = process.cwd();
const args = new Set(process.argv.slice(2));
const skipApi = args.has("--skip-api");

function run(label, command, commandArgs) {
  console.log(`\n━━━ ${label} ━━━\n`);
  execFileSync(command, commandArgs, { cwd: root, stdio: "inherit", env: process.env });
}

function gitLines(commandArgs) {
  return execFileSync("git", commandArgs, { cwd: root, encoding: "utf8" })
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

const files = [...new Set([
  ...gitLines(["diff", "--name-only"]),
  ...gitLines(["diff", "--cached", "--name-only"]),
  ...gitLines(["ls-files", "--others", "--exclude-standard"]),
])];

if (files.length === 0) {
  console.log("[verify-changed] no uncommitted files; nothing to verify");
  process.exit(0);
}

const has = (prefix) => files.some((file) => file === prefix || file.startsWith(`${prefix}/`));
const hasAny = (...prefixes) => prefixes.some(has);
const workerChanged = has("workers/backend");
const validationChanged = has("packages/validation");
const stateMatrixChanged = workerChanged || has("collections/uvs-api/state-matrix");
const databaseChanged = hasAny("packages/database", "workers/backend/migrations");
const webChanged = hasAny("apps/web", "packages/ui", "packages/platform-data", "packages/user-preferences");
const configChanged = files.some((file) =>
  /(?:^|\/)(package\.json|pnpm-lock\.yaml|turbo\.json|wrangler\.jsonc|vercel\.json|tsconfig[^/]*\.json|eslint\.config\.)$/.test(file),
);
const docsOnly = files.every((file) => /^(?:docs\/|README(?:\..*)?$|.*\.md$|\.gitignore$|\.cursorignore$)/.test(file));

run("whitespace and merge-marker check", "git", ["diff", "--check"]);

if (workerChanged) {
  run("Worker unit tests", "pnpm", ["test:backend:worker:all"]);
  run("Worker typecheck", "pnpm", ["typecheck:backend:worker"]);
}

if (webChanged || configChanged) {
  run("web lint", "pnpm", ["lint"]);
  run("web typecheck", "pnpm", ["--filter", "web", "typecheck"]);
}

if (databaseChanged) {
  run("database boundary", "pnpm", ["check:migration-boundary"]);
  run("database tests", "pnpm", ["--filter", "@universal-music-store/database", "test"]);
}

if (workerChanged || validationChanged || files.some((file) => file.startsWith("collections/uvs-api/"))) {
  if (skipApi) console.warn("[verify-changed] API verification skipped by --skip-api");
  else run("Bruno API contract (managed local Worker)", "pnpm", ["test:api:local"]);
}

if (stateMatrixChanged) {
  if (skipApi) console.warn("[verify-changed] Bruno state matrix skipped by --skip-api");
  else run("Bruno non-linear commerce state matrix (managed local Worker)", "pnpm", ["test:api:state-matrix:local"]);
}

if (files.some((file) => file.startsWith("scripts/"))) {
  run("stress safety", "pnpm", ["test:stress-safety"]);
}

if (docsOnly) console.log("[verify-changed] documentation-only change; runtime suites intentionally skipped");
console.log(`\n[verify-changed] verified ${files.length} changed path${files.length === 1 ? "" : "s"}`);
