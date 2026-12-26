import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const verifyChanged = readFileSync(new URL("./verify-changed.mjs", import.meta.url), "utf8");
const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

test("routes state-matrix verification through the combined managed Worker suite", () => {
  assert.equal(packageJson.scripts["test:api:managed"], "node scripts/run-bruno-contract-suite.mjs");
  assert.match(verifyChanged, /\["test:api:managed", "--state-matrix"\]/);
  assert.doesNotMatch(verifyChanged, /stateMatrixChanged\)\s*\{[\s\S]*test:api:state-matrix:local/);
});

test("pre-commit verification is limited to staged files", () => {
  assert.match(verifyChanged, /args\.has\("--staged"\)/);
  assert.match(verifyChanged, /gitLines\(\["diff", "--cached", "--name-only"\]\)/);
  assert.match(readFileSync(new URL("../.husky/pre-commit", import.meta.url), "utf8"), /verify:changed -- --staged/);
});
