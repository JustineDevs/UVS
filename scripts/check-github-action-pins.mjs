#!/usr/bin/env node

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const WORKFLOW_DIR = ".github/workflows";
const REQUIRED_PINS = {
  // This exact v4.4.0 SHA prevents the setup failure that blocked worker-deploy.
  "actions/setup-node": "49933ea5288caeca8642d1e84afbd3f7d6820020",
  // Keep CI cache restores immutable so build reuse cannot drift to an unreviewed action.
  "actions/cache": "5a3ec84eff668545956fd18022155c47e93e2684",
};

export function validateActionPins(source, file = "workflow") {
  const errors = [];
  for (const [action, expected] of Object.entries(REQUIRED_PINS)) {
    const pattern = new RegExp(`uses: ${action.replace("/", "\\/")}@([^\\s#]+)`, "g");
    for (const match of source.matchAll(pattern)) {
      if (match[1] !== expected) {
        errors.push(`${file}: ${action} must use ${expected}, found ${match[1]}`);
      }
    }
  }
  return errors;
}

function workflowFiles() {
  return readdirSync(WORKFLOW_DIR)
    .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
    .map((name) => join(WORKFLOW_DIR, name));
}

const errors = workflowFiles().flatMap((file) =>
  validateActionPins(readFileSync(file, "utf8"), file),
);

if (errors.length > 0) {
  console.error(`[github-action-pins] ${errors.length} invalid action pin(s)`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`[github-action-pins] ${workflowFiles().length} workflow files use approved immutable action pins.`);
}
