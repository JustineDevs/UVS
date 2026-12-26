#!/usr/bin/env node

import { REQUIRED_WORKER_SECRETS } from "./check-worker-secrets.mjs";

const DEPLOYMENT_SECRETS = [
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
  "APP_DB_URL",
  ...REQUIRED_WORKER_SECRETS,
];

const ENVIRONMENT_CONTRACTS = {
  Preview: {
    branch: "dev",
    secrets: DEPLOYMENT_SECRETS,
  },
  Production: {
    branch: "main",
    secrets: [
      ...DEPLOYMENT_SECRETS,
      "UVS_PRODUCTION_ORGANIZATION_ID",
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
    ],
  },
};

function namesFrom(list) {
  return new Set(
    (Array.isArray(list) ? list : [])
      .map((entry) => (entry && typeof entry === "object" ? String(entry.name ?? "") : ""))
      .filter(Boolean),
  );
}

export function validateDeploymentEnvironments(environments, details) {
  const failures = [];
  const known = new Set((environments ?? []).map((environment) => environment?.name));

  for (const [name, contract] of Object.entries(ENVIRONMENT_CONTRACTS)) {
    if (!known.has(name)) {
      failures.push(`${name} environment is missing`);
      continue;
    }

    const detail = details?.[name];
    if (!detail) {
      failures.push(`${name} environment details are missing`);
      continue;
    }
    if (detail.can_admins_bypass !== false) {
      failures.push(`${name} administrator bypass must be disabled`);
    }
    if (detail.deployment_branch_policy?.custom_branch_policies !== true
      || detail.deployment_branch_policy?.protected_branches === true) {
      failures.push(`${name} must use an explicit custom branch policy`);
    }

    const policies = namesFrom(detail.branchPolicies?.branch_policies);
    if (!policies.has(contract.branch)) {
      failures.push(`${name} must allow only the ${contract.branch} branch`);
    }

    const secrets = namesFrom(detail.secrets?.secrets);
    const missing = contract.secrets.filter((secret) => !secrets.has(secret));
    if (missing.length) {
      failures.push(`${name} secrets are missing: ${missing.join(", ")}`);
    }
  }

  return failures;
}

async function getJson(url, token, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "UVS-deployment-environment-audit",
    },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`github_deployment_environment_query_failed_${response.status}`);
  return body;
}

export async function auditDeploymentEnvironments({ repository, token, fetchImpl = fetch }) {
  if (!repository || !token) throw new Error("github_deployment_environment_credentials_missing");
  const base = `https://api.github.com/repos/${repository}`;
  const environmentResponse = await getJson(`${base}/environments`, token, fetchImpl);
  const details = {};

  for (const name of Object.keys(ENVIRONMENT_CONTRACTS)) {
    const environmentUrl = `${base}/environments/${encodeURIComponent(name)}`;
    details[name] = {
      ...(await getJson(environmentUrl, token, fetchImpl)),
      secrets: await getJson(`${environmentUrl}/secrets`, token, fetchImpl),
      branchPolicies: await getJson(`${environmentUrl}/deployment-branch-policies`, token, fetchImpl),
    };
  }

  return validateDeploymentEnvironments(environmentResponse.environments, details);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  auditDeploymentEnvironments({ repository: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN })
    .then((failures) => {
      if (failures.length) {
        console.error(JSON.stringify({ ok: false, failures }, null, 2));
        process.exitCode = 1;
      } else {
        console.log(JSON.stringify({ ok: true, environments: Object.keys(ENVIRONMENT_CONTRACTS) }));
      }
    })
    .catch((error) => {
      console.error(`[github-deployment-environments] ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    });
}
