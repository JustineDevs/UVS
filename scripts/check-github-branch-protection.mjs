#!/usr/bin/env node

const REQUIRED_CHECKS = ["gate", "pnpm-audit", "gitleaks", "trivy", "semgrep"];

function checkNames(protection) {
  return new Set([
    ...(Array.isArray(protection?.required_status_checks?.contexts) ? protection.required_status_checks.contexts : []),
    ...(Array.isArray(protection?.required_status_checks?.checks) ? protection.required_status_checks.checks.map((check) => check?.context).filter(Boolean) : []),
  ]);
}

export function validateProtection(branch, protection) {
  const failures = [];
  if (protection?.required_conversation_resolution?.enabled !== true) failures.push(`${branch}: required conversation resolution is disabled`);
  if (protection?.required_linear_history?.enabled !== true) failures.push(`${branch}: required linear history is disabled`);
  if (protection?.enforce_admins?.enabled !== true) failures.push(`${branch}: admin enforcement is disabled`);
  if (protection?.allow_force_pushes?.enabled === true) failures.push(`${branch}: force pushes are allowed`);
  if (protection?.allow_deletions?.enabled === true) failures.push(`${branch}: branch deletion is allowed`);
  if (protection?.required_status_checks?.strict !== true) failures.push(`${branch}: status checks are not strict`);
  const checks = checkNames(protection);
  for (const check of REQUIRED_CHECKS) if (!checks.has(check)) failures.push(`${branch}: required status check missing: ${check}`);
  if (branch === "main" && !checks.has("main changes must come from dev")) failures.push("main: promotion source check is missing");
  const reviewPolicy = protection?.required_pull_request_reviews;
  if (!reviewPolicy) {
    failures.push(`${branch}: pull-request review policy is missing`);
  } else {
    if (Number(reviewPolicy.required_approving_review_count) < 1) {
      failures.push(`${branch}: at least one approving review is required`);
    }
    if (reviewPolicy.require_last_push_approval !== true) {
      failures.push(`${branch}: approval after the last push is required`);
    }
  }
  return failures;
}

async function getProtection(repository, branch, token, fetchImpl = fetch) {
  const response = await fetchImpl(`https://api.github.com/repos/${repository}/branches/${encodeURIComponent(branch)}/protection`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "UVS-branch-protection-audit",
    },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`github_branch_protection_query_failed_${response.status}_${branch}`);
  return body;
}

async function main() {
  const token = String(process.env.GITHUB_TOKEN || "").trim();
  const repository = String(process.env.GITHUB_REPOSITORY || "").trim();
  if (!token || !repository) throw new Error("github_governance_credentials_missing");
  const failures = [];
  for (const branch of ["main", "dev"]) failures.push(...validateProtection(branch, await getProtection(repository, branch, token)));
  if (failures.length) {
    console.error(JSON.stringify({ ok: false, failures }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ ok: true, branches: ["main", "dev"], requiredConversationResolution: true, requiredChecks: REQUIRED_CHECKS }));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => {
  console.error(`[github-governance-audit] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
