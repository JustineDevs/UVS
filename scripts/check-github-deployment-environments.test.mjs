import test from "node:test";
import assert from "node:assert/strict";
import { validateDeploymentEnvironments } from "./check-github-deployment-environments.mjs";

const baseSecrets = [
  "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "APP_DB_URL",
  "AUTH_SECRET", "CMS_ADMIN_JWT_SECRET", "COURIER_TELEMETRY_SECRET",
  "CRON_SECRET", "HITPAY_API_KEY", "HITPAY_SALT", "INTERNAL_API_KEY",
  "JWT_SECRET", "PANCAKE_POS_API_KEY", "RESEND_API_KEY",
  "RESEND_FROM_EMAIL", "SUPABASE_SECRET_KEY", "SUPABASE_URL",
];

function environment(name, branch, secrets = baseSecrets) {
  return {
    name,
    can_admins_bypass: false,
    deployment_branch_policy: { custom_branch_policies: true, protected_branches: false },
    branchPolicies: { branch_policies: [{ name: branch, type: "branch" }] },
    secrets: { secrets: secrets.map((secret) => ({ name: secret })) },
  };
}

test("accepts the complete Preview and Production environment contracts", () => {
  const productionSecrets = [...baseSecrets, "UVS_PRODUCTION_ORGANIZATION_ID", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
  const details = {
    Preview: environment("Preview", "dev"),
    Production: environment("Production", "main", productionSecrets),
  };
  assert.deepEqual(validateDeploymentEnvironments(Object.values(details), details), []);
});

test("reports missing production secrets and branch restrictions", () => {
  const details = {
    Preview: environment("Preview", "dev"),
    Production: {
      ...environment("Production", "dev"),
      can_admins_bypass: true,
      secrets: { secrets: [] },
    },
  };
  const failures = validateDeploymentEnvironments(Object.values(details), details);
  assert.ok(failures.includes("Production administrator bypass must be disabled"));
  assert.ok(failures.includes("Production must allow only the main branch"));
  assert.ok(failures.some((failure) => failure.startsWith("Production secrets are missing:")));
});
