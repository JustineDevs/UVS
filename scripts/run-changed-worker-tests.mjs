#!/usr/bin/env node

import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const workerSourceRoot = "workers/backend/src";

function allWorkerTests(projectRoot = root) {
  return readdirSync(resolve(projectRoot, workerSourceRoot))
    .filter((file) => file.endsWith(".test.ts"))
    .map((file) => `${workerSourceRoot}/${file}`)
    .sort();
}

export function resolveWorkerTestFiles(files, projectRoot = root) {
  const changed = files
    .filter((file) => file.startsWith(`${workerSourceRoot}/`) && file.endsWith(".ts"))
    .map((file) => file.replaceAll("\\", "/"));
  const sourceFiles = changed.filter((file) => !file.endsWith(".test.ts"));
  const changedTests = changed.filter((file) => file.endsWith(".test.ts"));
  const focusedTests = new Set(changedTests);

  for (const source of sourceFiles) {
    const candidate = source.replace(/\.ts$/, ".test.ts");
    if (!existsSync(resolve(projectRoot, candidate))) return allWorkerTests(projectRoot);
    focusedTests.add(candidate);
  }

  return focusedTests.size > 0 ? [...focusedTests].sort() : allWorkerTests(projectRoot);
}

function changedFiles() {
  const read = (args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" })
      .split(/\r?\n/)
      .map((file) => file.trim())
      .filter(Boolean);
  return [
    ...read(["diff", "--name-only"]),
    ...read(["diff", "--cached", "--name-only"]),
    ...read(["ls-files", "--others", "--exclude-standard"]),
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.slice(2).filter((file) => file !== "--");
  const tests = resolveWorkerTestFiles(files.length > 0 ? files : changedFiles());
  console.log(`[worker-tests] running ${tests.length} focused test file(s)`);
  for (const test of tests) console.log(`- ${test}`);

  execFileSync("pnpm", ["exec", "tsx", "--test", ...tests], {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
}
