#!/usr/bin/env node

import { existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const webSourceRoot = "apps/web/src";
const webRoot = resolve(root, "apps/web");

function collectTests(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory()) return collectTests(file);
    if (!/\.test\.(?:c|m)?tsx?$/.test(entry.name)) return [];
    if (entry.name.includes(".integration.test.") || file.split("/").includes("__tests__")) return [];
    return [file];
  });
}

function relativeTestPath(file) {
  return file.replaceAll("\\", "/");
}

function testCandidates(file) {
  if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) return [file];
  if (file.endsWith(".ts")) return [file.replace(/\.ts$/, ".test.ts")];
  if (file.endsWith(".tsx")) {
    // Logic-only component tests commonly use .test.ts even when the
    // implementation is .tsx; keep both colocated forms focused.
    return [file.replace(/\.tsx$/, ".test.tsx"), file.replace(/\.tsx$/, ".test.ts")];
  }
  return [];
}

export function resolveWebTestFiles(files, projectRoot = root) {
  const changed = files.map(relativeTestPath);
  const webSourceFiles = changed.filter((file) => file.startsWith(`${webSourceRoot}/`));
  if (webSourceFiles.length === 0 || changed.some((file) => !file.startsWith(`${webSourceRoot}/`))) {
    return null;
  }

  const tests = new Set();
  for (const file of webSourceFiles) {
    const candidate = testCandidates(file).find((value) =>
      !value.includes(".integration.test.") &&
      !value.split("/").includes("__tests__") &&
      existsSync(resolve(projectRoot, value)),
    );
    if (!candidate) return null;
    tests.add(candidate);
  }

  return tests.size > 0 ? [...tests].sort() : null;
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
  const focusedTests = resolveWebTestFiles(files.length > 0 ? files : changedFiles(), root);

  if (!focusedTests) {
    console.log("[web-tests] no complete focused set; running the full web suite");
    execFileSync("pnpm", ["--filter", "web", "test"], {
      cwd: root,
      env: process.env,
      stdio: "inherit",
    });
  } else {
    console.log(`[web-tests] running ${focusedTests.length} focused test file(s) in one process`);
    for (const test of focusedTests) console.log(`- ${test}`);
    execFileSync("pnpm", ["exec", "tsx", "--test", "--test-concurrency=1", ...focusedTests.map((test) => resolve(root, test))], {
      cwd: webRoot,
      env: process.env,
      stdio: "inherit",
    });
  }
}
