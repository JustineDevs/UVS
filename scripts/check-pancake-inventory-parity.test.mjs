import test from "node:test";
import assert from "node:assert/strict";

import { compareInventoryParity } from "./check-pancake-inventory-parity.mjs";

const row = (variationId, quantity) => ({
  productId: "product-1",
  variationId,
  quantity,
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
      duplicateVariationIds: { pos: [], storefront: [] },
      invalidQuantities: [],
    },
  );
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
  assert.deepEqual(result.duplicateVariationIds, { pos: ["variation-1"], storefront: [] });
  assert.deepEqual(result.invalidQuantities, [
    { side: "pos", variationId: "variation-1", quantity: null },
    { side: "storefront", variationId: "variation-1", quantity: -1 },
  ]);
});
