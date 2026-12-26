import assert from "node:assert/strict";
import test from "node:test";
import { isSafeInternalPath, safeInternalPath } from "./safe-internal-path";

test("safe internal paths accept app routes with query strings", () => {
  assert.equal(isSafeInternalPath("/account/orders?tab=all"), true);
  assert.equal(safeInternalPath("/checkout", "/account/profile"), "/checkout");
});

test("safe internal paths reject external and control-character redirects", () => {
  for (const value of ["//evil.example", "/\\evil.example", "https://evil.example", "/\u0000bad"]) {
    assert.equal(isSafeInternalPath(value), false, value);
    assert.equal(safeInternalPath(value, "/account/profile"), "/account/profile");
  }
});
