import assert from "node:assert/strict";
import test from "node:test";
import { assertConfiguredPancakeShop, assertPancakeOrganization } from "./pancake-environment.ts";

test("dev runtime can only use the preview organization and POS shop", () => {
  assert.deepEqual(
    assertConfiguredPancakeShop(
      { APP_ENV: "dev", DEFAULT_ORGANIZATION_ID: "uvs-preview", PANCAKE_SHOP_ID: "1943092442" },
      "1943092442",
    ),
    { ok: true, shopId: "1943092442" },
  );
  assert.deepEqual(
    assertConfiguredPancakeShop(
      { APP_ENV: "dev", DEFAULT_ORGANIZATION_ID: "uvs-preview", PANCAKE_SHOP_ID: "430189493" },
      "430189493",
    ),
    { ok: false, code: "pancake_shop_environment_mismatch" },
  );
});

test("production runtime can only use the production organization and POS shop", () => {
  assert.deepEqual(
    assertConfiguredPancakeShop(
      { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", PANCAKE_SHOP_ID: "430189493" },
      "430189493",
    ),
    { ok: true, shopId: "430189493" },
  );
  assert.deepEqual(
    assertConfiguredPancakeShop(
      { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", PANCAKE_SHOP_ID: "1943092442" },
      "1943092442",
    ),
    { ok: false, code: "pancake_shop_environment_mismatch" },
  );
});

test("unknown environments retain explicit shop allowlisting without guessing a tenant", () => {
  assert.deepEqual(
    assertConfiguredPancakeShop({ PANCAKE_SHOP_ID: "test-shop" }, "test-shop"),
    { ok: true, shopId: "test-shop" },
  );
});

test("pancake organization must match the environment tenant", () => {
  assert.deepEqual(
    assertPancakeOrganization({ APP_ENV: "dev", DEFAULT_ORGANIZATION_ID: "uvs-preview" }, "uvs-preview"),
    { ok: true, organizationId: "uvs-preview" },
  );
  assert.deepEqual(
    assertPancakeOrganization({ APP_ENV: "dev", DEFAULT_ORGANIZATION_ID: "uvs-preview" }, "uvs-production"),
    { ok: false, code: "pancake_organization_environment_mismatch" },
  );
  assert.deepEqual(
    assertPancakeOrganization({ DEFAULT_ORGANIZATION_ID: "org-1" }, "org-2"),
    { ok: false, code: "pancake_organization_not_allowed" },
  );
});
