import test from "node:test";
import assert from "node:assert/strict";
import { resolveWorkerTestFiles } from "./run-changed-worker-tests.mjs";

test("maps a Worker source file to its matching focused test", () => {
  assert.deepEqual(
    resolveWorkerTestFiles(["workers/backend/src/pancake-catalog.ts"]),
    ["workers/backend/src/pancake-catalog.test.ts"],
  );
});

test("keeps explicitly changed Worker tests focused", () => {
  assert.deepEqual(
    resolveWorkerTestFiles(["workers/backend/src/cart-reconcile.test.ts"]),
    ["workers/backend/src/cart-reconcile.test.ts"],
  );
});

test("falls back to the complete Worker suite when no matching test exists", () => {
  const tests = resolveWorkerTestFiles(["workers/backend/src/new-shared-adapter.ts"]);
  assert.ok(tests.length > 1);
  assert.ok(tests.every((file) => file.startsWith("workers/backend/src/") && file.endsWith(".test.ts")));
});
