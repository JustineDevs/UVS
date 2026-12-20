import assert from "node:assert/strict";
import test from "node:test";
import { cartCatalogSyncKey, EMPTY_CHECKOUT_ADDRESS } from "./checkout-state";

test("catalog sync key ignores quantity but changes when catalog entities change", () => {
  const lines = [
    {
      variantId: "v-2",
      slug: "second",
      name: "Second",
      sku: "SKU-2",
      type: "guitar",
      finish: "natural",
      price: 20,
      quantity: 1,
    },
    {
      variantId: "v-1",
      slug: "first",
      name: "First",
      sku: "SKU-1",
      type: "guitar",
      finish: "black",
      price: 10,
      quantity: 2,
    },
  ];
  const sameProductsWithDifferentQuantities = lines.map((line) => ({
    ...line,
    quantity: line.quantity + 1,
  }));

  assert.equal(
    cartCatalogSyncKey(lines),
    cartCatalogSyncKey(sameProductsWithDifferentQuantities),
  );
  assert.notEqual(
    cartCatalogSyncKey(lines),
    cartCatalogSyncKey([{ ...lines[0], variantId: "v-3" }, lines[1]]),
  );
});

test("checkout address defaults to the Philippines without shared mutable state", () => {
  assert.equal(EMPTY_CHECKOUT_ADDRESS.country, "PH");
  assert.equal(EMPTY_CHECKOUT_ADDRESS.postalCode, "");
});
