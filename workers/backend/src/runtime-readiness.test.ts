import test from "node:test";
import assert from "node:assert/strict";
import { missingRuntimeSecrets } from "./runtime-readiness.ts";

test("local simulated mode does not require production integrations", () => {
  assert.deepEqual(missingRuntimeSecrets({ PANCAKE_ORDER_CREATION_ENABLED: "false" }), []);
});

test("deployed dev readiness requires catalog tenant identity even when order creation is disabled", () => {
  assert.deepEqual(missingRuntimeSecrets({ APP_ENV: "dev", PANCAKE_ORDER_CREATION_ENABLED: "false" }), [
    "DEFAULT_ORGANIZATION_ID",
    "PANCAKE_SHOP_ID",
    "PANCAKE_POS_API_URL",
  ]);
});

test("production readiness requires commerce, auth, email, storage, and online payment secrets", () => {
  const missing = missingRuntimeSecrets({ PANCAKE_ORDER_CREATION_ENABLED: "true" });
  assert.deepEqual(missing, [
    "AUTH_SECRET",
    "CMS_ADMIN_JWT_SECRET",
    "CRON_SECRET",
    "INTERNAL_API_KEY",
    "JWT_SECRET",
    "PANCAKE_POS_API_KEY",
    "PANCAKE_SHOP_ID",
    "PANCAKE_POS_API_URL",
    "RESEND_API_KEY",
    "RESEND_FROM_EMAIL",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_URL",
    "HITPAY_API_KEY",
    "HITPAY_SALT",
    "PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED",
    "EXTERNAL_MUTATION_SAFETY",
  ]);
});

test("dev readiness rejects a stale provider-write flag in local simulation", () => {
  const missing = missingRuntimeSecrets({
    APP_ENV: "dev",
    UVS_E2E_LOCAL: "1",
    UVS_STRESS_PROFILE: "local-simulated",
    PANCAKE_ORDER_CREATION_ENABLED: "true",
  });
  assert.equal(missing.includes("EXTERNAL_MUTATION_SAFETY"), true);
});

test("disabled online payment methods do not require HitPay", () => {
  const missing = missingRuntimeSecrets({
    PANCAKE_ORDER_CREATION_ENABLED: "true",
    PAYMENT_QRPH_ENABLED: "false",
    PAYMENT_CARD_ENABLED: "false",
  });
  assert.equal(missing.includes("HITPAY_API_KEY"), false);
  assert.equal(missing.includes("HITPAY_SALT"), false);
});

test("verified shipping readiness requires an explicit POS-reviewed province list", () => {
  const base = {
    PANCAKE_ORDER_CREATION_ENABLED: "true",
    PAYMENT_QRPH_ENABLED: "false",
    PAYMENT_CARD_ENABLED: "false",
    PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
  };
  assert.equal(missingRuntimeSecrets(base).includes("PANCAKE_SHIPPING_ALLOWED_PROVINCES"), true);
  assert.equal(missingRuntimeSecrets({ ...base, PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Cavite" }).includes("PANCAKE_SHIPPING_ALLOWED_PROVINCES"), false);
  assert.equal(missingRuntimeSecrets({ ...base, PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Cavite,,Metro Manila" }).includes("PANCAKE_SHIPPING_ALLOWED_PROVINCES"), true);
  assert.equal(missingRuntimeSecrets({ ...base, PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Cavite, cavite" }).includes("PANCAKE_SHIPPING_ALLOWED_PROVINCES"), true);
});

test("channel webhook secret is required only when a channel tenant is enabled", () => {
  const base = {
    PANCAKE_ORDER_CREATION_ENABLED: "true",
    PAYMENT_QRPH_ENABLED: "false",
    PAYMENT_CARD_ENABLED: "false",
  };
  assert.equal(missingRuntimeSecrets({ ...base, CHANNEL_TENANT_KEY: "tenant" }).includes("CHANNEL_WEBHOOK_SECRET"), true);
  assert.equal(missingRuntimeSecrets(base).includes("CHANNEL_WEBHOOK_SECRET"), false);
});
