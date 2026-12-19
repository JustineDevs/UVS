import test from "node:test";
import assert from "node:assert/strict";
import { missingDeploymentEnv, requiredDeploymentEnv } from "./check-deployment-env.mjs";

test("deployment credential contract keeps production-only provider checks explicit", () => {
  assert.deepEqual(requiredDeploymentEnv("preview").slice(0, 3), ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "APP_DB_URL"]);
  assert.ok(requiredDeploymentEnv("preview").includes("HITPAY_API_KEY"));
  assert.ok(requiredDeploymentEnv("preview").includes("SUPABASE_SECRET_KEY"));
  assert.deepEqual(requiredDeploymentEnv("production").slice(-5), [
    "UVS_PRODUCTION_ORGANIZATION_ID",
    "RESEND_API_KEY",
    "RESEND_FROM_EMAIL",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
  ]);
});

test("deployment credential check reports only missing names", () => {
  assert.deepEqual(missingDeploymentEnv({ CLOUDFLARE_API_TOKEN: "set" }, "preview").slice(0, 2), ["CLOUDFLARE_ACCOUNT_ID", "APP_DB_URL"]);
});
