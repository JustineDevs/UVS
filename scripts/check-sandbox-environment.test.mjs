import assert from "node:assert/strict";
import test from "node:test";
import { validateSandboxEnvironment } from "./check-sandbox-environment.mjs";

const secretNames = [
  "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "UVS_SANDBOX_APP_DB_URL", "UVS_SANDBOX_HYPERDRIVE_ID",
  "AUTH_SECRET", "CMS_ADMIN_JWT_SECRET", "COURIER_TELEMETRY_SECRET", "CRON_SECRET", "HITPAY_API_KEY", "HITPAY_SALT",
  "INTERNAL_API_KEY", "JWT_SECRET", "PANCAKE_POS_API_KEY", "PANCAKE_POS_API_URL", "RESEND_API_KEY", "RESEND_FROM_EMAIL",
  "SUPABASE_SECRET_KEY", "SUPABASE_URL", "UVS_STRESS_SANDBOX_PERMIT",
].map((name) => ({ name }));

const validEnvironment = () => ({
  can_admins_bypass: false,
  deployment_branch_policy: { protected_branches: true, custom_branch_policies: false },
});

test("accepts a protected sandbox environment with all isolated inputs", () => {
  assert.deepEqual(validateSandboxEnvironment(validEnvironment(), { secrets: secretNames }, { variables: [{ name: "UVS_SANDBOX_DB_HOST" }] }), []);
});

test("rejects sandbox environment drift and reports missing inputs", () => {
  const failures = validateSandboxEnvironment({ can_admins_bypass: true, deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } }, { secrets: [] }, { variables: [] });
  assert.match(failures.join("\n"), /administrator bypass/);
  assert.match(failures.join("\n"), /protected branches/);
  assert.match(failures.join("\n"), /secrets are missing/);
  assert.match(failures.join("\n"), /UVS_SANDBOX_DB_HOST/);
});
