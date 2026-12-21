import test from "node:test";
import assert from "node:assert/strict";
import { validateWorkerConfig } from "./cloudflare-worker-config-preflight.mjs";

const validConfig = `
  "env": {
    "dev": {
      "hyperdrive": [{ "binding": "APP_HYPERDRIVE", "id": "app-dev" }],
      "vars": {
        "ALLOWED_ORIGINS": "https://preview.uvmusicstore.shop,http://localhost:3000",
        "PUBLIC_SITE_URL": "https://preview.uvmusicstore.shop",
        "PUBLIC_WORKER_URL": "https://uvs-backend-preview.pcg0255.workers.dev",
        "CMS_ORGANIZATION_ID": "dev-tenant",
        "DEFAULT_ORGANIZATION_ID": "dev-tenant",
        "APP_ENV": "dev",
        "PANCAKE_SHOP_ID": "1943092442",
        "PANCAKE_POS_API_URL": "https://pos.pages.fm/api/v1",
        "PANCAKE_ORDER_CREATION_ENABLED": "false",
        "PANCAKE_SHIPPING_ALLOWED_PROVINCES": "",
        "PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED": "false",
        "HITPAY_API_BASE_URL": "https://api.sandbox.hit-pay.com",
        "PAYMENT_COD_ENABLED": "true",
        "PAYMENT_QRPH_ENABLED": "true",
        "PAYMENT_CARD_ENABLED": "true"
      }
    },
    "production": {
      "hyperdrive": [
        { "binding": "APP_HYPERDRIVE", "id": "app-prod" },
        { "binding": "APP_READ_REPLICA_HYPERDRIVE", "id": "app-prod-read" }
      ],
      "vars": {
        "ALLOWED_ORIGINS": "https://uvmusicstore.shop",
        "PUBLIC_SITE_URL": "https://uvmusicstore.shop",
        "PUBLIC_WORKER_URL": "https://uvs-backend-production.pcg0255.workers.dev",
        "CMS_ORGANIZATION_ID": "prod-tenant",
        "DEFAULT_ORGANIZATION_ID": "prod-tenant",
        "APP_ENV": "production",
        "PANCAKE_SHOP_ID": "430189493",
        "PANCAKE_POS_API_URL": "https://pos.pages.fm/api/v1",
        "PANCAKE_ORDER_CREATION_ENABLED": "true",
        "PANCAKE_SHIPPING_ALLOWED_PROVINCES": "",
        "PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED": "false",
        "HITPAY_API_BASE_URL": "https://api.hit-pay.com",
        "PAYMENT_COD_ENABLED": "true",
        "PAYMENT_QRPH_ENABLED": "false",
        "PAYMENT_CARD_ENABLED": "false"
      }
    }
  }
`;

test("accepts separate APP Hyperdrive bindings in both environments", () => {
  assert.deepEqual(validateWorkerConfig(validConfig), {
    ok: true,
    message: "Worker database bindings, tenant routing, Pancake shops, and environment-specific vars are explicit for dev and production.",
  });
});

test("rejects root-level shared vars that could leak across environments", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"env": {',
    '"vars": { "PUBLIC_SITE_URL": "https://uvmusicstore.shop" }, "env": {',
  ));
  assert.deepEqual(result, {
    ok: false,
    message: "Worker vars must be declared inside dev and production; root-level shared vars are not allowed.",
  });
});

test("rejects a config without an application database binding", () => {
  const result = validateWorkerConfig(validConfig.replaceAll("APP_HYPERDRIVE", "LEGACY_HYPERDRIVE"));
  assert.equal(result.ok, false);
  assert.match(result.message, /dev, production/);
  assert.match(result.message, /APP_HYPERDRIVE/);
});

test("reports only the environment missing the APP binding", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"binding": "APP_HYPERDRIVE", "id": "app-prod"',
    '"binding": "LEGACY_HYPERDRIVE", "id": "legacy-prod"',
  ));
  assert.deepEqual(result, {
    ok: false,
    message:
      "Missing APP_HYPERDRIVE binding in: production. Provision the UVS application database Hyperdrive before deployment.",
  });
});

test("accepts production without a separate read replica", () => {
  const result = validateWorkerConfig(validConfig.replace(
    ',\n        { "binding": "APP_READ_REPLICA_HYPERDRIVE", "id": "app-prod-read" }',
    '',
  ));
  assert.equal(result.ok, true);
});

test("rejects container bindings in the Worker-only topology", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"env": {',
    '"containers": [{ "class_name": "RetiredCommerceContainer" }], "env": {',
  ));
  assert.equal(result.ok, false);
  assert.match(result.message, /container binding/);
});

test("rejects arbitrary legacy container bindings, not only known names", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"env": {',
    '"vars": { "LEGACY_CONTAINER": "removed" }, "env": {',
  ));
  assert.equal(result.ok, false);
  assert.match(result.message, /container binding/);
});

test("rejects environment-specific vars that are only inherited from the root", () => {
  const result = validateWorkerConfig(validConfig.replaceAll('"CMS_ORGANIZATION_ID": "dev-tenant",', ''));
  assert.equal(result.ok, false);
  assert.match(result.message, /dev\.CMS_ORGANIZATION_ID/);
});

test("rejects a preview environment pointing at the stable storefront", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"PUBLIC_SITE_URL": "https://preview.uvmusicstore.shop"',
    '"PUBLIC_SITE_URL": "https://uvmusicstore.shop"',
  ));
  assert.equal(result.ok, false);
  assert.match(result.message, /origins are misaligned/);
});

test("rejects Production CORS access from the Preview storefront", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"ALLOWED_ORIGINS": "https://uvmusicstore.shop",',
    '"ALLOWED_ORIGINS": "https://uvmusicstore.shop,https://preview.uvmusicstore.shop",',
  ));
  assert.deepEqual(result, {
    ok: false,
    message: "Worker environment origins are misaligned: dev must use the preview site and preview Worker; production must use the stable site and production Worker.",
  });
});

test("rejects Preview Worker CORS access from the stable storefront", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"ALLOWED_ORIGINS": "https://preview.uvmusicstore.shop,http://localhost:3000",',
    '"ALLOWED_ORIGINS": "https://preview.uvmusicstore.shop,https://uvmusicstore.shop",',
  ));
  assert.deepEqual(result, {
    ok: false,
    message: "Worker environment origins are misaligned: dev must use the preview site and preview Worker; production must use the stable site and production Worker.",
  });
});

test("rejects a production Worker scoped to a test tenant", () => {
  const result = validateWorkerConfig(validConfig.replaceAll('"prod-tenant"', '"e2e-admin"'));
  assert.deepEqual(result, {
    ok: false,
    message: "Production Worker organization vars must be a real production tenant; test, local, development, and placeholder values are forbidden.",
  });
});

test("rejects a production Worker with an unresolved organization placeholder", () => {
  const result = validateWorkerConfig(validConfig.replaceAll('"prod-tenant"', '"__REQUIRED_PRODUCTION_ORGANIZATION_ID__"'));
  assert.deepEqual(result, {
    ok: false,
    message: "Production Worker organization vars must be a real production tenant; test, local, development, and placeholder values are forbidden.",
  });
});

test("allows a preview-only deployment while keeping the production tenant gate available", () => {
  const previewConfig = validConfig.replaceAll('"prod-tenant"', '"__REQUIRED_PRODUCTION_ORGANIZATION_ID__"');
  assert.equal(validateWorkerConfig(previewConfig, { target: "dev" }).ok, true);
});

test("accepts a protected production tenant override", () => {
  const productionConfig = validConfig.replaceAll('"prod-tenant"', '"__REQUIRED_PRODUCTION_ORGANIZATION_ID__"');
  assert.equal(validateWorkerConfig(productionConfig, { target: "production", productionOrganization: "real-production-tenant" }).ok, true);
});

test("rejects preview payment configuration that could reach live providers", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"HITPAY_API_BASE_URL": "https://api.sandbox.hit-pay.com"',
    '"HITPAY_API_BASE_URL": "https://api.hit-pay.com"',
  ));
  assert.equal(result.ok, false);
  assert.match(result.message, /payment\/POS environments are misaligned/);
});

test("rejects production gateway payment methods when the release contract is COD-only", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '"PAYMENT_QRPH_ENABLED": "false"',
    '"PAYMENT_QRPH_ENABLED": "true"',
  ));
  assert.equal(result.ok, false);
  assert.match(result.message, /explicit COD-only flags/);
});

test("rejects a Worker config that relies on payment flag defaults", () => {
  const result = validateWorkerConfig(validConfig.replace(
    '        "PAYMENT_CARD_ENABLED": "false"\n',
    '',
  ));
  assert.equal(result.ok, false);
  assert.match(result.message, /production\.PAYMENT_CARD_ENABLED/);
});
