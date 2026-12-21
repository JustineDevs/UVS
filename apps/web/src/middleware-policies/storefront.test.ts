import assert from "node:assert/strict";
import test from "node:test";
import { isMaintenancePath } from "./storefront";

test("maintenance policy matches only the maintenance route boundary", () => {
  assert.equal(isMaintenancePath("/maintenance"), true);
  assert.equal(isMaintenancePath("/maintenance/status"), true);
  assert.equal(isMaintenancePath("/maintenance-old"), false);
  assert.equal(isMaintenancePath("/maintenance-room"), false);
  assert.equal(isMaintenancePath("/shop/maintenance"), false);
});
