#!/usr/bin/env node

import { readFileSync } from "node:fs";

export const REQUIRED_WORKER_SECRETS = [
  "AUTH_SECRET",
  "CMS_ADMIN_JWT_SECRET",
  "COURIER_TELEMETRY_SECRET",
  "CRON_SECRET",
  "HITPAY_API_KEY",
  "HITPAY_SALT",
  "INTERNAL_API_KEY",
  "JWT_SECRET",
  "PANCAKE_POS_API_KEY",
  "PANCAKE_POS_API_URL",
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_URL",
];

export function missingWorkerSecrets(secretList, required = REQUIRED_WORKER_SECRETS) {
  const available = new Set(
    (Array.isArray(secretList) ? secretList : [])
      .map((entry) => (entry && typeof entry === "object" && "name" in entry ? String(entry.name) : ""))
      .filter(Boolean),
  );
  return required.filter((name) => !available.has(name));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const filePath = process.argv[2];
  const workerName = process.argv[3] ?? "Worker";
  if (!filePath) {
    console.error("Usage: node scripts/check-worker-secrets.mjs <secret-list.json> [worker-name]");
    process.exitCode = 2;
  } else {
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(filePath, "utf8"));
    } catch {
      console.error(`[worker-secrets] Could not read Wrangler secret inventory for ${workerName}.`);
      process.exitCode = 1;
    }
    if (parsed) {
      const missing = missingWorkerSecrets(parsed);
      if (missing.length > 0) {
        console.error(`[worker-secrets] ${workerName} is missing required secrets: ${missing.join(", ")}`);
        process.exitCode = 1;
      } else {
        console.log(`[worker-secrets] ${workerName} has all required secret names.`);
      }
    }
  }
}
