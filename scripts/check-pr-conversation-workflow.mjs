#!/usr/bin/env node

import { readFileSync } from "node:fs";

const workflow = readFileSync(".github/workflows/pr-conversation-gate.yml", "utf8");
const required = [
  "pull_request:",
  "pull_request_review:",
  "pull_request_review_comment:",
  "permissions:",
  "pull-requests: read",
  "GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}",
  "PR_NUMBER: ${{ github.event.pull_request.number }}",
  "run: node scripts/check-pr-conversations.mjs",
];
const forbidden = ["contents: write", "pull-requests: write", "continue-on-error: true"];
const missing = required.filter((fragment) => !workflow.includes(fragment));
const unsafe = forbidden.filter((fragment) => workflow.includes(fragment));
if (missing.length || unsafe.length) {
  console.error(JSON.stringify({ ok: false, missing, unsafe }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ ok: true, failClosed: true, permissions: "pull-requests:read" }));
}
