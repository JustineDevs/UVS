import test from "node:test";
import assert from "node:assert/strict";
import { validateEnvExample, validateProductionEnv } from "./check-env-example-contract.mjs";

const block = (prefix) => [
  `${prefix}_APP_DB_URL=value`,
  `${prefix}_SUPABASE_URL=value`,
  `${prefix}_SUPABASE_PUBLISHABLE_KEY=value`,
  `${prefix}_SUPABASE_SECRET_KEY=value`,
  `${prefix}_SUPABASE_STORAGE_URL=value`,
  `${prefix}_NEXT_PUBLIC_SUPABASE_URL=value`,
  `${prefix}_NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=value`,
].join("\n");

test("accepts separate Preview and Production Supabase blocks", () => {
  assert.deepEqual(validateEnvExample(`${block("PREVIEW")}\n${block("PRODUCTION")}`), []);
});

test("rejects duplicate unscoped Supabase keys", () => {
  const errors = validateEnvExample("APP_DB_URL=preview\nAPP_DB_URL=production");
  assert.ok(errors.some((error) => error.includes("duplicate keys")));
  assert.ok(errors.some((error) => error.includes("unscoped Supabase runtime key")));
});

test("rejects local simulation flags in production env", () => {
  assert.ok(validateProductionEnv("UVS_E2E_LOCAL=0\nUVS_STRESS_PROFILE=local-simulated").length > 0);
  assert.deepEqual(validateProductionEnv("UVS_E2E_LOCAL=0\nPANCAKE_ORDER_CREATION_ENABLED=true"), []);
});
