#!/usr/bin/env node

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const root = process.cwd();

function testCandidate(file) {
  if (file.endsWith(".test.mjs") || file.endsWith(".test.cjs")) return file;
  if (file.endsWith(".mjs")) return file.replace(/\.mjs$/, ".test.mjs");
  if (file.endsWith(".cjs")) return file.replace(/\.cjs$/, ".test.cjs");
  if (file.endsWith(".js")) return file.replace(/\.js$/, ".test.js");
  return null;
}

export function resolveScriptTestFiles(files, projectRoot = root) {
  const changed = files
    .filter((file) => file.startsWith("scripts/") && /\.(?:m?js|cjs)$/.test(file))
    .map((file) => file.replaceAll("\\", "/"));
  const tests = new Set();

  for (const file of changed) {
    const candidate = testCandidate(file);
    if (!candidate || !existsSync(resolve(projectRoot, candidate))) return null;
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
  const tests = resolveScriptTestFiles(files.length > 0 ? files : changedFiles());
  if (!tests) {
    console.log("[script-tests] no complete focused set; caller must run the full stress suite");
    process.exit(2);
  }

  console.log(`[script-tests] running ${tests.length} focused test file(s)`);
  for (const test of tests) console.log(`- ${test}`);
  execFileSync("node", ["--test", ...tests], {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
}
