const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveStressProfile } = require("./stress-profile.cjs");

const local = {
  UVS_STRESS_STOREFRONT_ORIGIN: "http://127.0.0.1:3000",
  UVS_STRESS_WORKER_ORIGIN: "http://127.0.0.1:8787",
  PANCAKE_ORDER_CREATION_ENABLED: "false",
};

test("defaults to local-readonly and refuses provider writes", () => {
  assert.deepEqual(resolveStressProfile(local), {
    profile: "local-readonly",
    storefrontOrigin: "http://127.0.0.1:3000",
    workerOrigin: "http://127.0.0.1:8787",
    allowExternalMutation: false,
    orderCreationEnabled: false,
  });
});

test("local profiles reject production origins", () => {
  assert.throws(() => resolveStressProfile({
    ...local,
    UVS_STRESS_STOREFRONT_ORIGIN: "https://uvmusicstore.shop",
  }), /refuses production origin/);
});

test("local profiles reject enabled Pancake creation", () => {
  assert.throws(() => resolveStressProfile({
    ...local,
    PANCAKE_ORDER_CREATION_ENABLED: "true",
  }), /refuses PANCAKE_ORDER_CREATION_ENABLED/);
});

test("local profiles reject production organization or shop targets", () => {
  assert.throws(() => resolveStressProfile({
    ...local,
    DEFAULT_ORGANIZATION_ID: "uvs-production",
  }), /refuses production organization\/shop target/);
  assert.throws(() => resolveStressProfile({
    ...local,
    PANCAKE_SHOP_ID: "430189493",
  }), /refuses production organization\/shop target/);
});

test("sandbox mutation requires explicit opt-in and tenant", () => {
  assert.throws(() => resolveStressProfile({ ...local, UVS_STRESS_PROFILE: "sandbox-mutation" }), /requires UVS_STRESS_ALLOW_EXTERNAL_MUTATION/);
  const context = resolveStressProfile({
    ...local,
    UVS_STRESS_PROFILE: "sandbox-mutation",
    UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
    UVS_STRESS_SANDBOX_ORGANIZATION_ID: "sandbox-org",
    DEFAULT_ORGANIZATION_ID: "sandbox-org",
    UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop",
    PANCAKE_SHOP_ID: "sandbox-shop",
    UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1",
    UVS_STRESS_SANDBOX_PERMIT: JSON.stringify({ version: 1, organizationId: "sandbox-org", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "held", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() }),
    PANCAKE_ORDER_CREATION_ENABLED: "true",
    UVS_STRESS_STOREFRONT_ORIGIN: "https://preview.uvmusicstore.shop",
    UVS_STRESS_WORKER_ORIGIN: "https://uvs-backend-preview.pcg0255.workers.dev",
  });
  assert.equal(context.allowExternalMutation, true);
  assert.equal(context.orderCreationEnabled, true);
});

test("sandbox mutation refuses an unverified logistics boundary", () => {
  assert.throws(() => resolveStressProfile({
    ...local,
    UVS_STRESS_PROFILE: "sandbox-mutation",
    UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
    UVS_STRESS_SANDBOX_ORGANIZATION_ID: "sandbox-org",
    DEFAULT_ORGANIZATION_ID: "sandbox-org",
    UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop",
    PANCAKE_SHOP_ID: "sandbox-shop",
    PANCAKE_ORDER_CREATION_ENABLED: "true",
    UVS_STRESS_STOREFRONT_ORIGIN: "https://preview.uvmusicstore.shop",
    UVS_STRESS_WORKER_ORIGIN: "https://uvs-backend-preview.pcg0255.workers.dev",
  }), /requires UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED=1/);
});

test("sandbox mutation refuses a missing or expired permit", () => {
  assert.throws(() => resolveStressProfile({
    ...local,
    UVS_STRESS_PROFILE: "sandbox-mutation",
    UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
    UVS_STRESS_SANDBOX_ORGANIZATION_ID: "sandbox-org",
    DEFAULT_ORGANIZATION_ID: "sandbox-org",
    UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop",
    PANCAKE_SHOP_ID: "sandbox-shop",
    UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1",
    PANCAKE_ORDER_CREATION_ENABLED: "true",
  }), /requires a valid, unexpired, exact-scope/);
});

test("production preflight is read-only even against production origins", () => {
  assert.deepEqual(resolveStressProfile({
    UVS_STRESS_PROFILE: "production-preflight",
    UVS_STRESS_STOREFRONT_ORIGIN: "https://uvmusicstore.shop",
    UVS_STRESS_WORKER_ORIGIN: "https://uvs-backend-production.pcg0255.workers.dev",
    PANCAKE_ORDER_CREATION_ENABLED: "false",
  }).allowExternalMutation, false);
});
