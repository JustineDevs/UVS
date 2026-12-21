#!/usr/bin/env node

const REQUIRED_SECRETS = [
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
  "UVS_SANDBOX_APP_DB_URL",
  "UVS_SANDBOX_HYPERDRIVE_ID",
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
  "UVS_STRESS_SANDBOX_PERMIT",
];

export function validateSandboxEnvironment(environment, secrets, variables, branchPolicies) {
  const failures = [];
  if (!environment) failures.push("preview-sandbox environment is missing");
  if (environment?.can_admins_bypass !== false) failures.push("preview-sandbox administrator bypass must be disabled");
  if (environment?.deployment_branch_policy?.protected_branches === true) failures.push("preview-sandbox must not allow every protected branch");
  if (environment?.deployment_branch_policy?.custom_branch_policies !== true) failures.push("preview-sandbox must use an explicit custom branch policy");
  const devPolicy = (branchPolicies?.branch_policies || []).find((policy) => policy?.name === "dev" && policy?.type === "branch");
  if (!devPolicy) failures.push("preview-sandbox must allow only the dev branch");
  const secretNames = new Set((secrets?.secrets || []).map((secret) => secret?.name).filter(Boolean));
  const missingSecrets = REQUIRED_SECRETS.filter((name) => !secretNames.has(name));
  if (missingSecrets.length) failures.push(`preview-sandbox secrets are missing: ${missingSecrets.join(", ")}`);
  const variableNames = new Set((variables?.variables || []).map((variable) => variable?.name).filter(Boolean));
  if (!variableNames.has("UVS_SANDBOX_DB_HOST")) failures.push("preview-sandbox variable UVS_SANDBOX_DB_HOST is missing");
  return failures;
}

async function getJson(url, token, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "UVS-sandbox-environment-audit",
    },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`github_sandbox_environment_query_failed_${response.status}`);
  return body;
}

export async function auditSandboxEnvironment({ repository, token, fetchImpl = fetch }) {
  if (!repository || !token) throw new Error("github_sandbox_environment_credentials_missing");
  const base = `https://api.github.com/repos/${repository}/environments/preview-sandbox`;
  const [environment, secrets, variables, branchPolicies] = await Promise.all([
    getJson(base, token, fetchImpl),
    getJson(`${base}/secrets`, token, fetchImpl),
    getJson(`${base}/variables`, token, fetchImpl),
    getJson(`${base}/deployment-branch-policies`, token, fetchImpl),
  ]);
  return validateSandboxEnvironment(environment, secrets, variables, branchPolicies);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  auditSandboxEnvironment({ repository: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN })
    .then((failures) => {
      if (failures.length) {
        console.error(JSON.stringify({ ok: false, failures }, null, 2));
        process.exitCode = 1;
      } else {
        console.log(JSON.stringify({ ok: true, environment: "preview-sandbox", protectedBranchesOnly: true, adminBypass: false }));
      }
    })
    .catch((error) => {
      console.error(`[sandbox-environment-audit] ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    });
}
