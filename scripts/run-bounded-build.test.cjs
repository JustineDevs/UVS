"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { boundedInteger, resolveBuildConcurrency } = require("./run-bounded-build.cjs");

test("build concurrency defaults to a safe bounded parallelism", () => {
  assert.equal(resolveBuildConcurrency({}), 2);
  assert.equal(resolveBuildConcurrency({ UVS_BUILD_CONCURRENCY: "1" }), 1);
  assert.equal(resolveBuildConcurrency({ UVS_BUILD_CONCURRENCY: "2" }), 2);
});

test("build concurrency rejects invalid or oversubscribed values", () => {
  assert.equal(resolveBuildConcurrency({ UVS_BUILD_CONCURRENCY: "0" }), 2);
  assert.equal(resolveBuildConcurrency({ UVS_BUILD_CONCURRENCY: "3" }), 2);
  assert.equal(resolveBuildConcurrency({ UVS_BUILD_CONCURRENCY: "fast" }), 2);
  assert.equal(boundedInteger("4", 2, 1, 2), 2);
});
