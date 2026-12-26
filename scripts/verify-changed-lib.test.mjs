import test from "node:test";
import assert from "node:assert/strict";
import { classifyChangedFiles, missingApiContract } from "./verify-changed-lib.mjs";

test("recognizes config files with concrete extensions", () => {
  assert.equal(classifyChangedFiles(["apps/web/eslint.config.mjs"]).configChanged, true);
  assert.equal(classifyChangedFiles(["tsconfig.json"]).configChanged, true);
  assert.equal(classifyChangedFiles(["docs/release.md"]).configChanged, false);
});

test("requires Bruno coverage for route-like Worker changes", () => {
  assert.equal(missingApiContract(["workers/backend/src/orders.ts"]), true);
  assert.equal(
    missingApiContract(["workers/backend/src/orders.ts", "collections/uvs-api/checkout/post-order.bru"]),
    false,
  );
});

test("does not require a collection for Worker-only unit tests", () => {
  assert.equal(missingApiContract(["workers/backend/src/orders.test.ts"]), false);
});
