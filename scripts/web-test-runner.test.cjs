const test = require("node:test");
const assert = require("node:assert/strict");

const { resolveConcurrency } = require("../apps/web/scripts/run-all-tests.cjs");

test("web test runner derives a bounded default from available parallelism", () => {
  assert.equal(resolveConcurrency(undefined, 100, 16), 8);
  assert.equal(resolveConcurrency(undefined, 100, 4), 2);
});

test("web test runner respects explicit concurrency and caps it to test count", () => {
  assert.equal(resolveConcurrency("4", 3, 16), 3);
  assert.equal(resolveConcurrency("invalid", 100, 16), 8);
  assert.equal(resolveConcurrency("0", 100, 16), 8);
});
