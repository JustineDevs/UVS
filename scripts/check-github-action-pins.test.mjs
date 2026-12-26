import test from "node:test";
import assert from "node:assert/strict";
import { validateActionPins } from "./check-github-action-pins.mjs";

test("accepts the approved immutable action pins", () => {
  const source = [
    "- uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0",
  ].join("\\n");
  assert.deepEqual(validateActionPins(source, "fixture.yml"), []);
});

test("rejects an unreviewed cache action SHA", () => {
  const source = "- uses: actions/cache@5a3ec84eff668545956fd18022155c47e93e2600";
  assert.equal(validateActionPins(source, "fixture.yml").length, 1);
});

test("rejects a typo in an action SHA", () => {
  const source = "- uses: actions/setup-node@49933da5288caeca8642d1e84afbd3f7d6820024";
  assert.equal(validateActionPins(source, "fixture.yml").length, 1);
});
