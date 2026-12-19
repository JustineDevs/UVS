#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { REQUIRED_WORKER_SECRETS } from "./check-worker-secrets.mjs";

const workflowPath = ".github/workflows/worker-deploy.yml";

export function missingWorkflowSecrets(source, required = REQUIRED_WORKER_SECRETS) {
  const syncStart = source.indexOf("- name: Synchronize Worker runtime secrets");
  const inventoryStart = source.indexOf("- name: Verify Worker secret inventory", syncStart);
  const syncBlock = syncStart >= 0 && inventoryStart >= 0 ? source.slice(syncStart, inventoryStart) : "";
  return required.filter((name) => {
    const githubMapping = name + ": ${{ secrets." + name + " }}";
    return !source.includes(githubMapping) || !syncBlock.includes(name);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let source;
  try {
    source = readFileSync(workflowPath, "utf8");
  } catch {
    console.error(`[worker-deploy-workflow] Could not read ${workflowPath}`);
    process.exitCode = 1;
  }
  if (source) {
    const missing = missingWorkflowSecrets(source);
    if (missing.length > 0) {
      console.error(`[worker-deploy-workflow] runtime secrets are not mapped and synchronized: ${missing.join(", ")}`);
      process.exitCode = 1;
    } else {
      console.log("[worker-deploy-workflow] runtime secret mappings and synchronization are complete.");
    }
  }
}
