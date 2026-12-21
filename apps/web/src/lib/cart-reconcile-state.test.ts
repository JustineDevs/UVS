import assert from "node:assert/strict";
import test from "node:test";

import {
  cartReconcileLineErrors,
  cartReconcileRequestLines,
  parseCartReconcileResponse,
} from "./cart-reconcile-state";

test("cart reconcile requests contain only variant identity and quantity", () => {
  assert.deepEqual(
    cartReconcileRequestLines([
      {
        variantId: "v1",
        quantity: 2,
        slug: "guitar",
        name: "Guitar",
        sku: "G-1",
        type: "guitar",
        finish: "black",
        price: 100,
        thumbnail: "https://example.com/image.jpg",
      },
    ]),
    [{ variantId: "v1", quantity: 2 }],
  );
});

test("cart reconcile line errors ignore malformed and successful rows", () => {
  assert.deepEqual(
    cartReconcileLineErrors({
      lines: [
        { variantId: "v1", status: "error" },
        { variantId: "v2", status: "current" },
        { variantId: 3, status: "error" },
        null,
      ],
    }),
    { v1: "This item could not be refreshed. Try again." },
  );
});

test("cart reconcile response normalizes provider metadata and drops invalid rows", () => {
  assert.deepEqual(
    parseCartReconcileResponse({
      lines: [
        { variantId: "v1", quantity: 2, price: 100 },
        { status: "unavailable" },
        { variantId: "v2", status: "over_limit" },
      ],
      cartTotal: 200,
      currency: " php ",
      reconciledAt: "2026-12-20T00:00:00.000Z",
    }),
    {
      lines: [
        { variantId: "v1", quantity: 2, price: 100 },
        { variantId: "v2", status: "over_limit" },
      ],
      cartTotal: 200,
      currencyCode: "PHP",
      reconciledAt: "2026-12-20T00:00:00.000Z",
    },
  );
});

test("cart reconcile response treats invalid totals and metadata as absent", () => {
  assert.deepEqual(parseCartReconcileResponse({ cartTotal: "200", currency: "  " }), {
    lines: [],
    cartTotal: null,
    currencyCode: null,
    reconciledAt: null,
  });
});
