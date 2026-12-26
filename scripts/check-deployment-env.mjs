#!/usr/bin/env node

import { REQUIRED_WORKER_SECRETS } from "./check-worker-secrets.mjs";

export function requiredDeploymentEnv(target = "preview") {
  const required = [
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID",
    "APP_DB_URL",
    ...REQUIRED_WORKER_SECRETS,
  ];
  if (target !== "production") required.push("UVS_STRESS_SANDBOX_PERMIT");
  if (target === "production") {
    required.push(
      "UVS_PRODUCTION_ORGANIZATION_ID",
      "RESEND_API_KEY",
      "RESEND_FROM_EMAIL",
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
    );
  }
  return required;
}

export function missingDeploymentEnv(env = process.env, target = "preview") {
  return requiredDeploymentEnv(target).filter((name) => !env[name]?.trim());
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const target = process.argv[2] === "production" ? "production" : "preview";
  const missing = missingDeploymentEnv(process.env, target);
  if (missing.length > 0) {
    console.error(`[deployment-env] ${target} deployment is missing GitHub Actions secrets: ${missing.join(", ")}`);
    process.exitCode = 1;
  } else {
    console.log(`[deployment-env] ${target} deployment credentials are present.`);
  }
}
