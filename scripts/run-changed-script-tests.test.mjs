import test from "node:test";
import assert from "node:assert/strict";
import { resolveScriptTestFiles } from "./run-changed-script-tests.mjs";

test("maps a tested script to its matching test", () => {
  assert.deepEqual(
    resolveScriptTestFiles(["scripts/check-deployed-health-contract.mjs"]),
    ["scripts/check-deployed-health-contract.test.mjs"],
  );
});

test("keeps an explicitly changed script test focused", () => {
  assert.deepEqual(
    resolveScriptTestFiles(["scripts/check-deployed-health-contract.test.mjs"]),
    ["scripts/check-deployed-health-contract.test.mjs"],
  );
});

test("returns no focused set when any changed script has no matching test", () => {
  assert.equal(
    resolveScriptTestFiles(["scripts/verify-changed.mjs"]),
    null,
  );
});
