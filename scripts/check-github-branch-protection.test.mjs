import assert from "node:assert/strict";
import test from "node:test";
import { validateProtection } from "./check-github-branch-protection.mjs";

const checks = ["gate", "pnpm-audit", "gitleaks", "trivy", "semgrep"];
const valid = (branch) => ({
  required_status_checks: { strict: true, contexts: [...checks, ...(branch === "main" ? ["main changes must come from dev"] : [])] },
  required_pull_request_reviews: { required_approving_review_count: 1, require_last_push_approval: true },
  required_conversation_resolution: { enabled: true },
  required_linear_history: { enabled: true },
  enforce_admins: { enabled: true },
  allow_force_pushes: { enabled: false },
  allow_deletions: { enabled: false },
});

test("branch protection audit accepts the complete main and dev policy", () => {
  assert.deepEqual(validateProtection("main", valid("main")), []);
  assert.deepEqual(validateProtection("dev", valid("dev")), []);
});

test("branch protection audit fails when conversation resolution or required checks drift", () => {
  const protection = valid("main");
  protection.required_conversation_resolution.enabled = false;
  protection.required_status_checks.contexts = ["gate"];
  const failures = validateProtection("main", protection);
  assert.match(failures.join("\n"), /required conversation resolution is disabled/);
  assert.match(failures.join("\n"), /required status check missing: pnpm-audit/);
  assert.match(failures.join("\n"), /promotion source check is missing/);
});

test("branch protection audit rejects destructive branch settings", () => {
  const protection = valid("dev");
  protection.allow_force_pushes.enabled = true;
  protection.allow_deletions.enabled = true;
  const failures = validateProtection("dev", protection);
  assert.deepEqual(failures, ["dev: force pushes are allowed", "dev: branch deletion is allowed"]);
});

test("branch protection audit rejects a zero-approval or stale-last-push policy", () => {
  const protection = valid("dev");
  protection.required_pull_request_reviews.required_approving_review_count = 0;
  protection.required_pull_request_reviews.require_last_push_approval = false;
  const failures = validateProtection("dev", protection);
  assert.match(failures.join("\n"), /at least one approving review is required/);
  assert.match(failures.join("\n"), /approval after the last push is required/);
});
