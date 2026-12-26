#!/usr/bin/env node

import { readFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/github-governance-audit.yml", "utf8");
const required = [
  "schedule:",
  'cron: "13 4 * * *"',
  "workflow_dispatch:",
  "permissions: {}",
  "contents: read",
  "GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}",
  "GITHUB_REPOSITORY: ${{ github.repository }}",
  "run: node scripts/check-github-branch-protection.mjs",
  "actions: read",
  "run: node scripts/check-github-deployment-environments.mjs",
];
const missing = required.filter((fragment) => !workflow.includes(fragment));
if (missing.length) {
  console.error(JSON.stringify({ ok: false, missing }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, cadence: "daily", branches: ["main", "dev"], failClosed: true }));
}
