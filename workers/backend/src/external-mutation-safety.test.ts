import assert from "node:assert/strict";
import test from "node:test";
import {
  assertExternalMutationAllowed,
  claimSandboxMutationOrderSlot,
  externalMutationBlockReason,
  ExternalMutationBlockedError,
  hasClaimedSandboxMutationOrderSlot,
} from "./external-mutation-safety.ts";
import { createPancakeOrder } from "./pancake-order-client.ts";
import { createHitPayPaymentRequest } from "./hitpay.ts";
import { createGatewayCheckout } from "./pancake-payment-attempts.ts";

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
  const permit = JSON.stringify({ version: 1, organizationId: "uvs-sandbox", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "held", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  const base = {
    APP_ENV: "dev",
    UVS_STRESS_PROFILE: "sandbox-mutation",
    UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
    UVS_STRESS_SANDBOX_ORGANIZATION_ID: "uvs-sandbox",
    DEFAULT_ORGANIZATION_ID: "uvs-sandbox",
    UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop",
    PANCAKE_SHOP_ID: "sandbox-shop",
    UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1",
    UVS_STRESS_SANDBOX_PERMIT: permit,
  };
  assert.equal(externalMutationBlockReason(base), null);
  assert.equal(externalMutationBlockReason({ ...base, UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "0" }), "logistics_sandbox_not_verified");
  assert.equal(externalMutationBlockReason({ ...base, PANCAKE_SHOP_ID: "production-shop" }), "sandbox_shop_mismatch");
  assert.equal(externalMutationBlockReason({ ...base, DEFAULT_ORGANIZATION_ID: "uvs-preview" }), "sandbox_organization_mismatch");
  assert.equal(externalMutationBlockReason({ ...base, PANCAKE_POS_API_URL: "https://pos.example.test/api/v1" }), "sandbox_pancake_endpoint_required");
  assert.equal(externalMutationBlockReason({ ...base, UVS_STRESS_SANDBOX_PERMIT: JSON.stringify({ version: 1 }) }), "sandbox_permit_missing_or_invalid");
  assert.equal(externalMutationBlockReason({ ...base, HITPAY_API_BASE_URL: "https://api.hit-pay.com" }, "hitpay"), "sandbox_hitpay_endpoint_required");
  assert.equal(externalMutationBlockReason(base, "logistics"), "logistics_external_mutation_not_approved");
  const logisticsSandboxPermit = JSON.stringify({ version: 1, organizationId: "uvs-sandbox", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "sandbox", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  assert.equal(externalMutationBlockReason({ ...base, UVS_STRESS_SANDBOX_PERMIT: logisticsSandboxPermit }, "logistics"), "sandbox_permit_missing_or_invalid");
  assert.equal(externalMutationBlockReason(base, "logistics"), "logistics_external_mutation_not_approved");
});

test("sandbox order permit is atomically single-use", async () => {
  const permit = JSON.stringify({ version: 1, organizationId: "uvs-sandbox", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "held", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  const env = { UVS_STRESS_PROFILE: "sandbox-mutation", UVS_STRESS_SANDBOX_PERMIT: permit };
  let inserts = 0;
  const database = { query: async <T extends Record<string, unknown>>() => { inserts += 1; return { rows: (inserts === 1 ? [{ idempotency_key: "slot" }] : []) as T[], rowCount: inserts === 1 ? 1 : 0 }; } };
  assert.equal(await claimSandboxMutationOrderSlot(database, env), true);
  assert.equal(await claimSandboxMutationOrderSlot(database, env), false);
});

test("sandbox payment transport requires the durable order slot", async () => {
  const permit = JSON.stringify({ version: 1, organizationId: "uvs-sandbox", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "held", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  let calls = 0;
  const database = {
    query: async <T extends Record<string, unknown>>(sql: string) => {
      if (/payment_attempts/.test(sql)) return { rows: [] as T[], rowCount: 0 };
      assert.match(sql, /worker_idempotency_records/);
      return { rows: [] as T[], rowCount: 0 };
    },
  };
  const env = {
    APP_ENV: "dev",
    UVS_STRESS_PROFILE: "sandbox-mutation",
    UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
    UVS_STRESS_SANDBOX_ORGANIZATION_ID: "uvs-sandbox",
    DEFAULT_ORGANIZATION_ID: "uvs-sandbox",
    UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop",
    PANCAKE_SHOP_ID: "sandbox-shop",
    UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1",
    UVS_STRESS_SANDBOX_PERMIT: permit,
    HITPAY_API_BASE_URL: "https://api.sandbox.hit-pay.com",
    HITPAY_API_KEY: "sandbox-key",
    STOREFRONT_PUBLIC_URL: "https://preview.uvmusicstore.shop",
    fetch: async () => {
      calls += 1;
      return new Response("{}", { status: 201 });
    },
  };
  assert.equal(await hasClaimedSandboxMutationOrderSlot(database, env), false);
  await assert.rejects(
    createGatewayCheckout(env, database, {
      organizationId: "uvs-sandbox",
      orderId: "UVS-TEST-order-1",
      correlationId: "00000000-0000-4000-8000-000000000001",
      idempotencyKey: "checkout-test",
      amountMinor: 100,
      currency: "PHP",
      email: "qa@example.com",
      name: "QA",
      phone: "09171234567",
      shippingAddress: {
        address: "1 Main Street",
        fullName: "QA",
        phoneNumber: "09171234567",
        province: "Metro Manila",
        district: "Manila",
        commune: "Ermita",
        postCode: "1000",
        countryCode: "PH",
      },
      paymentMethod: "card_cybersource",
    }),
    /sandbox_order_slot_not_claimed/,
  );
  assert.equal(calls, 0);
});

test("production is allowed to use its own configured external integrations", () => {
  const production = { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", PANCAKE_SHOP_ID: "430189493", PANCAKE_POS_API_URL: "https://pos.pages.fm/api/v1", HITPAY_API_BASE_URL: "https://api.hit-pay.com" };
  assert.equal(externalMutationBlockReason(production), null);
  assert.equal(externalMutationBlockReason({ ...production, UVS_E2E_LOCAL: "1" }), "local_runtime_flag_forbidden_in_production");
  assert.equal(externalMutationBlockReason({ ...production, PANCAKE_POS_API_URL: "https://sandbox.invalid" }), "production_pancake_endpoint_mismatch");
  assert.equal(externalMutationBlockReason({ ...production, HITPAY_API_BASE_URL: "https://api.sandbox.hit-pay.com" }, "hitpay"), "production_hitpay_endpoint_mismatch");
  assert.equal(externalMutationBlockReason(production, "logistics"), "production_logistics_adapter_not_approved");
  assert.equal(externalMutationBlockReason({ ...production, DEFAULT_ORGANIZATION_ID: "uvs-preview" }, "hitpay"), "production_runtime_identity_mismatch");
  assert.equal(externalMutationBlockReason({ ...production, DEFAULT_ORGANIZATION_ID: "uvs-preview" }, "resend"), "production_runtime_identity_mismatch");
  assert.equal(externalMutationBlockReason({ APP_ENV: "production", UVS_STRESS_PROFILE: "production-preflight" }), "stress_profile_cannot_write_production");
  assert.equal(externalMutationBlockReason({ APP_ENV: "production", UVS_STRESS_PROFILE: "sandbox-mutation" }), "stress_profile_cannot_write_production");
  assert.equal(externalMutationBlockReason({ APP_ENV: "dev", DEFAULT_ORGANIZATION_ID: "uvs-production", PANCAKE_SHOP_ID: "430189493", UVS_STRESS_PROFILE: "sandbox-mutation" }), "production_target_forbidden_from_local_runtime");
  assert.throws(
    () => assertExternalMutationAllowed({ ...production, DEFAULT_ORGANIZATION_ID: "uvs-preview" }, "pancake"),
    /production_runtime_identity_mismatch/,
  );
  assert.throws(
    () => assertExternalMutationAllowed({ ...production, PANCAKE_SHOP_ID: "1943092442" }, "pancake"),
    /preview_shop_forbidden_in_production/,
  );
  assert.throws(
    () => assertExternalMutationAllowed({ ...production, HITPAY_API_BASE_URL: "https://api.sandbox.hit-pay.com" }, "hitpay"),
    /production_hitpay_endpoint_mismatch/,
  );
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

test("the HitPay adapter refuses a local write before transport", async () => {
  let calls = 0;
  await assert.rejects(
    createHitPayPaymentRequest(
      {
        APP_ENV: "dev",
        UVS_STRESS_PROFILE: "local-simulated",
        HITPAY_API_KEY: "test-key",
        STOREFRONT_PUBLIC_URL: "http://127.0.0.1:3000",
        fetch: async () => {
          calls += 1;
          return new Response("{}", { status: 201 });
        },
      },
      {
        amountMinor: 100,
        currency: "PHP",
        referenceNumber: "local-order",
        email: "qa@example.com",
        name: "QA",
        phone: "+639171234567",
        address: { line1: "1 Main Street", city: "Manila", state: "Metro Manila", country: "PH", postal_code: "1000" },
        purpose: "Local test",
        orderId: "local-order",
      },
    ),
    /external_mutation_blocked:hitpay:/,
  );
  assert.equal(calls, 0);
});

test("the sandbox adapter rejects an order without the permit prefix before transport", async () => {
  let calls = 0;
  const permit = JSON.stringify({ version: 1, organizationId: "uvs-sandbox", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "held", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  await assert.rejects(
    createPancakeOrder(
      { APP_ENV: "dev", UVS_STRESS_PROFILE: "sandbox-mutation", UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1", UVS_STRESS_SANDBOX_ORGANIZATION_ID: "uvs-sandbox", DEFAULT_ORGANIZATION_ID: "uvs-sandbox", UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop", PANCAKE_SHOP_ID: "sandbox-shop", UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1", UVS_STRESS_SANDBOX_PERMIT: permit, PANCAKE_POS_API_KEY: "test-key", fetch: async () => { calls += 1; return new Response("{}", { status: 200 }); } },
      { shopId: "sandbox-shop", billFullName: "QA", billPhoneNumber: "09171234567", billEmail: "qa@example.com", items: [{ productId: "p", variationId: "v", quantity: 1, retailPrice: 1, discountEachProduct: 0, isDiscountPercent: false, isBonusProduct: false, isWholesale: false, oneTimeProduct: false }], shippingAddress: { address: "1 Main Street", fullName: "QA", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" }, shippingFee: 0, totalDiscount: 0, isFreeShipping: true, status: 0, cash: 0, note: "test", customId: "uvs-not-a-canary-order" },
    ),
    /pancake_sandbox_order_prefix_invalid/,
  );
  assert.equal(calls, 0);
});

test("the sandbox adapter requires the durable order slot before transport", async () => {
  let calls = 0;
  const permit = JSON.stringify({ version: 1, organizationId: "uvs-sandbox", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "held", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  await assert.rejects(
    createPancakeOrder(
      { APP_ENV: "dev", UVS_STRESS_PROFILE: "sandbox-mutation", UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1", UVS_STRESS_SANDBOX_ORGANIZATION_ID: "uvs-sandbox", DEFAULT_ORGANIZATION_ID: "uvs-sandbox", UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop", PANCAKE_SHOP_ID: "sandbox-shop", UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1", UVS_STRESS_SANDBOX_PERMIT: permit, PANCAKE_POS_API_KEY: "test-key", fetch: async () => { calls += 1; return new Response("{}", { status: 200 }); } },
      { shopId: "sandbox-shop", billFullName: "QA", billPhoneNumber: "09171234567", billEmail: "qa@example.com", items: [{ productId: "p", variationId: "v", quantity: 1, retailPrice: 1, discountEachProduct: 0, isDiscountPercent: false, isBonusProduct: false, isWholesale: false, oneTimeProduct: false }], shippingAddress: { address: "1 Main Street", fullName: "QA", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" }, shippingFee: 0, totalDiscount: 0, isFreeShipping: true, status: 0, cash: 0, note: "test", customId: "UVS-TEST-order-1" },
    ),
    /pancake_sandbox_order_slot_not_claimed/,
  );
  assert.equal(calls, 0);
});

test("1,000 concurrent dev attempts cannot reach production POS or payment transports", async () => {
  let calls = 0;
  const devTargetingProduction = {
    APP_ENV: "dev",
    DEFAULT_ORGANIZATION_ID: "uvs-production",
    PANCAKE_SHOP_ID: "430189493",
    PANCAKE_POS_API_URL: "https://pos.pages.fm/api/v1",
    HITPAY_API_BASE_URL: "https://api.hit-pay.com",
    PANCAKE_POS_API_KEY: "must-not-be-used",
    HITPAY_API_KEY: "must-not-be-used",
    STOREFRONT_PUBLIC_URL: "http://127.0.0.1:3000",
    fetch: async () => {
      calls += 1;
      return new Response("{}", { status: 200 });
    },
  };
  const orderInput = {
    shopId: "430189493",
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
    note: "stress",
    customId: "UVS-TEST-production-target",
  };
  const orderAttempts = await Promise.all(Array.from({ length: 1_000 }, () => createPancakeOrder(devTargetingProduction, orderInput).then(() => null, (error) => error)));
  const paymentAttempts = await Promise.all(Array.from({ length: 1_000 }, () => createHitPayPaymentRequest(devTargetingProduction, {
    amountMinor: 100,
    currency: "PHP",
    referenceNumber: "UVS-TEST-production-target",
    email: "qa@example.com",
    name: "QA",
    phone: "09171234567",
    address: { line1: "1 Main Street", city: "Manila", state: "Metro Manila", country: "PH", postal_code: "1000" },
    purpose: "stress",
    orderId: "UVS-TEST-production-target",
  }).then(() => null, (error) => error)));
  assert.equal(orderAttempts.filter(Boolean).length, 1_000);
  assert.equal(paymentAttempts.filter(Boolean).length, 1_000);
  assert.equal(calls, 0);
});
