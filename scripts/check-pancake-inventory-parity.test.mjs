import test from "node:test";
import assert from "node:assert/strict";

import { compareInventoryParity, inventoryParityWorkerOrigin, sourceVariation, storefrontVariationRows, validateInventoryParityRuntime } from "./check-pancake-inventory-parity.mjs";

const row = (variationId, quantity) => ({
  productId: "product-1",
  variationId,
  quantity,
  available: true,
});

const runtime = {
  APP_ENV: "dev",
  UVS_E2E_LOCAL: "1",
  PANCAKE_ORDER_CREATION_ENABLED: "false",
  DEFAULT_ORGANIZATION_ID: "uvs-preview",
  PANCAKE_SHOP_ID: "1943092442",
  PANCAKE_POS_API_URL: "https://pos.pages.fm/api/v1",
};

test("inventory parity requires the exact preview tenant, shop, and POS origin", () => {
  assert.deepEqual(validateInventoryParityRuntime(runtime), {
    providerOrigin: "https://pos.pages.fm",
    shopId: "1943092442",
    organizationId: "uvs-preview",
  });
  assert.throws(() => validateInventoryParityRuntime({ ...runtime, DEFAULT_ORGANIZATION_ID: "uvs-production" }), /preview_tenant/);
  assert.throws(() => validateInventoryParityRuntime({ ...runtime, PANCAKE_SHOP_ID: "430189493" }), /preview_shop/);
  assert.throws(() => validateInventoryParityRuntime({ ...runtime, PANCAKE_POS_API_URL: "https://evil.example/api/v1" }), /approved_pancake_origin/);
});

test("inventory parity preview target requires explicit remote opt-in and the canonical preview Worker", () => {
  const preview = { ...runtime, UVS_E2E_LOCAL: undefined, UVS_INVENTORY_PARITY_TARGET: "preview", UVS_INVENTORY_PARITY_ALLOW_REMOTE: "1" };
  assert.deepEqual(inventoryParityWorkerOrigin(preview), "https://uvs-backend-preview.pcg0255.workers.dev");
  assert.deepEqual(validateInventoryParityRuntime(preview), {
    providerOrigin: "https://pos.pages.fm",
    shopId: "1943092442",
    organizationId: "uvs-preview",
  });
  assert.throws(() => validateInventoryParityRuntime({ ...preview, UVS_INVENTORY_PARITY_ALLOW_REMOTE: "0" }), /remote_opt_in/);
  assert.throws(() => inventoryParityWorkerOrigin({ ...preview, UVS_STRESS_WORKER_ORIGIN: "https://uvs-backend-production.pcg0255.workers.dev" }), /preview_worker/);
});

test("inventory parity accepts exact POS and Storefront variation quantities", () => {
  assert.deepEqual(
    compareInventoryParity([row("variation-1", 4)], [row("variation-1", 4)]),
    {
      ok: true,
      sourceCount: 1,
      storefrontCount: 1,
      missingFromStorefront: [],
      extraInStorefront: [],
      quantityMismatches: [],
      productMismatches: [],
      availabilityMismatches: [],
      unknownAvailability: [],
      duplicateVariationIds: { pos: [], storefront: [] },
      invalidQuantities: [],
    },
  );
});

test("inventory parity flattens every projected variation on a paginated response", () => {
  assert.deepEqual(storefrontVariationRows({ products: [
    { id: "product-1", variants: [{ id: "variation-1", inventory_quantity: 4, available: true }] },
    { id: "product-2", variants: [{ id: "variation-2", inventory_quantity: 7, available: false }] },
  ] }), [
    { productId: "product-1", variationId: "variation-1", quantity: 4, available: true },
    { productId: "product-2", variationId: "variation-2", quantity: 7, available: false },
  ]);
});

test("inventory parity derives POS availability from hidden, locked, and unpublished flags", () => {
  assert.equal(sourceVariation({ product_id: "p", id: "v", remain_quantity: 4, is_hidden: false, is_locked: false }).available, true);
  assert.equal(sourceVariation({ product_id: "p", id: "v", remain_quantity: 4, is_hidden: true }).available, false);
  assert.equal(sourceVariation({ product_id: "p", id: "v", remain_quantity: 4, is_locked: true }).available, false);
  assert.equal(sourceVariation({ product_id: "p", id: "v", remain_quantity: 4, product: { id: "p", is_published: false } }).available, false);
});

test("inventory parity identifies missing, extra, and quantity-drifted variations", () => {
  const result = compareInventoryParity(
    [row("variation-missing", 3), row("variation-drift", 4)],
    [row("variation-drift", 2), row("variation-extra", 9)],
  );
  assert.equal(result.ok, false);
  assert.deepEqual(result.missingFromStorefront, ["variation-missing"]);
  assert.deepEqual(result.extraInStorefront, ["variation-extra"]);
  assert.deepEqual(result.quantityMismatches, [
    { variationId: "variation-drift", pos: 4, storefront: 2 },
  ]);
  assert.deepEqual(result.productMismatches, []);
  assert.deepEqual(result.availabilityMismatches, []);
  assert.deepEqual(result.unknownAvailability, []);
  assert.deepEqual(result.duplicateVariationIds, { pos: [], storefront: [] });
  assert.deepEqual(result.invalidQuantities, []);
});

test("inventory parity treats an empty POS source as a non-match", () => {
  const result = compareInventoryParity([], [row("variation-extra", 1)]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.missingFromStorefront, []);
  assert.deepEqual(result.extraInStorefront, ["variation-extra"]);
});

test("inventory parity fails closed on duplicate IDs, unknown quantities, and product drift", () => {
  const result = compareInventoryParity(
    [row("variation-1", null), row("variation-1", 4)],
    [{ productId: "wrong-product", variationId: "variation-1", quantity: -1 }],
  );
  assert.equal(result.ok, false);
  assert.deepEqual(result.productMismatches, [{ variationId: "variation-1", pos: "product-1", storefront: "wrong-product" }]);
  assert.deepEqual(result.availabilityMismatches, []);
  assert.deepEqual(result.duplicateVariationIds, { pos: ["variation-1"], storefront: [] });
  assert.deepEqual(result.invalidQuantities, [
    { side: "pos", variationId: "variation-1", quantity: null },
    { side: "storefront", variationId: "variation-1", quantity: -1 },
  ]);
});

test("inventory parity identifies POS and Storefront availability drift", () => {
  const result = compareInventoryParity(
    [{ ...row("variation-1", 4), available: true }],
    [{ ...row("variation-1", 4), available: false }],
  );
  assert.equal(result.ok, false);
  assert.deepEqual(result.availabilityMismatches, [
    { variationId: "variation-1", pos: true, storefront: false },
  ]);
});

test("inventory parity fails closed when either side omits availability", () => {
  const result = compareInventoryParity(
    [{ productId: "product-1", variationId: "variation-1", quantity: 4, available: undefined }],
    [{ productId: "product-1", variationId: "variation-1", quantity: 4, available: true }],
  );
  assert.equal(result.ok, false);
  assert.deepEqual(result.unknownAvailability, [
    { side: "pos", variationId: "variation-1", available: undefined },
  ]);
});
