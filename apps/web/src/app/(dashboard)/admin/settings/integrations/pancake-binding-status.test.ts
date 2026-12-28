import assert from "node:assert/strict";
import test from "node:test";
import { resolvePancakeBindingLookup } from "./pancake-binding-status";

test("binding lookup reports an error instead of staying in the loading state", () => {
  assert.deepEqual(
    resolvePancakeBindingLookup(undefined, new Error("Binding request timed out.")),
    { state: "error", message: "Binding request timed out." },
  );
});

test("binding lookup distinguishes loading, unbound, and ready responses", () => {
  assert.deepEqual(resolvePancakeBindingLookup(undefined, undefined), { state: "loading" });
  assert.deepEqual(resolvePancakeBindingLookup({ binding: null }, undefined), { state: "unbound" });
  assert.deepEqual(resolvePancakeBindingLookup({ binding: { shopId: "1943092442" } }, undefined), {
    state: "ready",
    binding: { shopId: "1943092442" },
  });
});
