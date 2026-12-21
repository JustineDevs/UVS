import assert from "node:assert/strict";
import test from "node:test";
import {
  assertExternalMutationAllowed,
  externalMutationBlockReason,
  ExternalMutationBlockedError,
} from "./external-mutation-safety.ts";
import { createPancakeOrder } from "./pancake-order-client.ts";

test("local simulation blocks every external mutation even when stale provider flags are enabled", () => {
  const env = {
    APP_ENV: "dev",
    UVS_E2E_LOCAL: "1",
    UVS_STRESS_PROFILE: "local-simulated",
    UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
    PANCAKE_ORDER_CREATION_ENABLED: "true",
  };
  assert.equal(externalMutationBlockReason(env), "local_runtime_requires_sandbox_mutation_profile");
  assert.throws(() => assertExternalMutationAllowed(env, "pancake"), (error: unknown) => {
    return error instanceof ExternalMutationBlockedError && error.provider === "pancake";
  });
});

test("sandbox mutation requires exact organization and shop identity", () => {
  const base = {
    APP_ENV: "dev",
    UVS_STRESS_PROFILE: "sandbox-mutation",
    UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
    UVS_STRESS_SANDBOX_ORGANIZATION_ID: "uvs-sandbox",
    DEFAULT_ORGANIZATION_ID: "uvs-sandbox",
    UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop",
    PANCAKE_SHOP_ID: "sandbox-shop",
    UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1",
  };
  assert.equal(externalMutationBlockReason(base), null);
  assert.equal(externalMutationBlockReason({ ...base, UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "0" }), "logistics_sandbox_not_verified");
  assert.equal(externalMutationBlockReason({ ...base, PANCAKE_SHOP_ID: "production-shop" }), "sandbox_shop_mismatch");
  assert.equal(externalMutationBlockReason({ ...base, DEFAULT_ORGANIZATION_ID: "uvs-preview" }), "sandbox_organization_mismatch");
});

test("production is allowed to use its own configured external integrations", () => {
  assert.equal(externalMutationBlockReason({ APP_ENV: "production" }), null);
  assert.equal(externalMutationBlockReason({ APP_ENV: "production", UVS_STRESS_PROFILE: "production-preflight" }), "stress_profile_cannot_write_production");
  assert.equal(externalMutationBlockReason({ APP_ENV: "production", UVS_STRESS_PROFILE: "sandbox-mutation" }), "stress_profile_cannot_write_production");
});

test("an undeclared runtime cannot make an external mutation", () => {
  assert.equal(externalMutationBlockReason({}), "runtime_environment_missing_or_unknown");
});

test("the Pancake adapter refuses a local write before transport", async () => {
  let calls = 0;
  await assert.rejects(
    createPancakeOrder(
      {
        APP_ENV: "dev",
        UVS_E2E_LOCAL: "1",
        UVS_STRESS_PROFILE: "local-simulated",
        PANCAKE_SHOP_ID: "preview-shop",
        PANCAKE_POS_API_KEY: "test-key",
        fetch: async () => {
          calls += 1;
          return new Response("{}", { status: 200 });
        },
      },
      {
        shopId: "preview-shop",
        billFullName: "QA",
        billPhoneNumber: "09171234567",
        billEmail: "qa@example.com",
        items: [{ productId: "p", variationId: "v", quantity: 1, retailPrice: 1, discountEachProduct: 0, isDiscountPercent: false, isBonusProduct: false, isWholesale: false, oneTimeProduct: false }],
        shippingAddress: { address: "1 Main Street", fullName: "QA", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" },
        shippingFee: 0,
        totalDiscount: 0,
        isFreeShipping: true,
        status: 0,
        cash: 0,
        note: "test",
        customId: "uvs-test-1",
      },
    ),
    /external_mutation_blocked/,
  );
  assert.equal(calls, 0);
});
