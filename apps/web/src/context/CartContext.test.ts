import assert from "node:assert/strict";
import test from "node:test";
import { resolveCartHydration } from "./CartContext";
import type { CartLine } from "@/lib/cart";

const line: CartLine = {
  variantId: "variant-1",
  quantity: 1,
  slug: "guitar",
  name: "Guitar",
  sku: "G-1",
  type: "acoustic",
  finish: "natural",
  price: 2991,
};

test("keeps a locally changed draft over a stale non-empty server cart", () => {
  const localDraft = [line];
  const result = resolveCartHydration({ lines: [{ ...line, quantity: 3 }] }, localDraft, true);
  assert.equal(result.lines, localDraft);
  assert.equal(result.source, "local-draft");
  assert.equal(result.persistLines, false);
});

test("uses a non-empty server cart when no local draft exists", () => {
  const serverLines = [{ ...line, quantity: 2 }];
  const result = resolveCartHydration({ lines: serverLines, cartId: "cart-1" }, [], false);
  assert.deepEqual(result.lines, serverLines);
  assert.equal(result.cartId, "cart-1");
  assert.equal(result.source, "server");
  assert.equal(result.persistLines, true);
});

test("falls back to the local draft when the resume service is unavailable", () => {
  const localDraft = [line];
  const result = resolveCartHydration({ error: "unavailable" }, localDraft, false);
  assert.equal(result.lines, localDraft);
  assert.equal(result.cartId, null);
  assert.equal(result.source, "local-fallback");
});

test("clears an authoritative empty server cart", () => {
  const result = resolveCartHydration({ cartId: "cart-1" }, [], false);
  assert.deepEqual(result.lines, []);
  assert.equal(result.cartId, "cart-1");
  assert.equal(result.source, "empty-server");
  assert.equal(result.persistLines, true);
});
