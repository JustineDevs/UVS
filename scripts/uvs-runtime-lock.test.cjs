"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { canShareExistingLock } = require("./uvs-runtime-lock.cjs");

test("read-only tests may share an active dev lock", () => {
  assert.equal(
    canShareExistingLock(
      { mode: "dev", pid: process.pid, pgid: process.pid },
      ["dev"],
    ),
    true,
  );
});

test("builds and independent runtime sessions remain exclusive", () => {
  const active = { mode: "build", pid: process.pid, pgid: process.pid };
  assert.equal(canShareExistingLock(active, ["dev"]), false);
  assert.equal(canShareExistingLock(active, []), false);
});

test("stale or malformed lock records are never shared", () => {
  assert.equal(canShareExistingLock({ mode: "dev", pid: 0 }, ["dev"]), false);
  assert.equal(canShareExistingLock({ mode: "dev" }, ["dev"]), false);
  assert.equal(canShareExistingLock(null, ["dev"]), false);
});
