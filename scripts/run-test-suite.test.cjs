const test = require("node:test");
const assert = require("node:assert/strict");

const { resolveConcurrency } = require("./run-test-suite.cjs");

test("test suite derives a bounded local default from available parallelism", () => {
  assert.equal(resolveConcurrency(undefined, 16), 6);
  assert.equal(resolveConcurrency(undefined, 4), 2);
  assert.equal(resolveConcurrency(undefined, 2), 2);
});

test("test suite respects explicit concurrency and caps it to stage count", () => {
  assert.equal(resolveConcurrency("2", 16), 2);
  assert.equal(resolveConcurrency("invalid", 16), 6);
  assert.equal(resolveConcurrency("8", 16), 6);
  assert.equal(resolveConcurrency("6", 16, 2), 2);
});
