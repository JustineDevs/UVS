#!/usr/bin/env node

import { readFileSync, writeFileSync } from "node:fs";

const TEMPLATE = "workers/backend/wrangler.preview-sandbox.jsonc";
const DEV_HYPERDRIVE_ID = "670f984853514e0ea8f61aa4956d2155";
const PRODUCTION_HYPERDRIVE_ID = "801b922b54e74e0295c0e7d785b80966";

export function validateSandboxHyperdriveId(value) {
  const id = String(value ?? "").trim();
  if (!/^[a-f0-9]{32}$/i.test(id)) throw new Error("sandbox_hyperdrive_id_invalid");
  if (id.toLowerCase() === DEV_HYPERDRIVE_ID || id.toLowerCase() === PRODUCTION_HYPERDRIVE_ID) {
    throw new Error("sandbox_hyperdrive_id_must_be_dedicated");
  }
  return id;
}

export function renderSandboxWorkerConfig(template, hyperdriveId) {
  const id = validateSandboxHyperdriveId(hyperdriveId);
  const rendered = String(template).replaceAll("__UVS_SANDBOX_HYPERDRIVE_ID__", id);
  if (rendered.includes("__UVS_SANDBOX_HYPERDRIVE_ID__")) throw new Error("sandbox_hyperdrive_placeholder_not_replaced");
  if (rendered.includes("uvs-backend-preview.pcg0255.workers.dev") || rendered.includes("uvs-backend-production.pcg0255.workers.dev")) {
    throw new Error("sandbox_worker_config_references_shared_worker");
  }
  if (!rendered.includes('"name": "uvs-backend-preview-sandbox"') || !rendered.includes('"PANCAKE_ORDER_CREATION_ENABLED": "true"')) {
    throw new Error("sandbox_worker_config_scope_missing");
  }
  return rendered;
}

function argument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const output = argument("--output");
  const hyperdriveId = process.env.UVS_SANDBOX_HYPERDRIVE_ID || argument("--hyperdrive-id");
  if (!output || !hyperdriveId) {
    console.error("Usage: UVS_SANDBOX_HYPERDRIVE_ID=<dedicated-id> node scripts/generate-sandbox-worker-config.mjs --output <path>");
    process.exitCode = 2;
  } else {
    try {
      writeFileSync(output, renderSandboxWorkerConfig(readFileSync(TEMPLATE, "utf8"), hyperdriveId), { mode: 0o600 });
      console.log(`Generated isolated sandbox Worker config at ${output}`);
    } catch (error) {
      console.error(`[sandbox-worker-config] ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
}
