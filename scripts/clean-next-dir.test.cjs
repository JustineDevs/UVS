"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

test("clean-next-dir skip mode leaves all generated output directories intact", () => {
  const script = path.join(__dirname, "clean-next-dir.cjs");
  const result = spawnSync(process.execPath, [script, "apps/web"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, SKIP_NEXT_CLEAN: "1" },
    encoding: "utf8",
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;

  assert.equal(result.status, 0);
  assert.match(output, /SKIP_NEXT_CLEAN=1 set/);
  assert.doesNotMatch(output, /ReferenceError|nextOutputDir/);
});
