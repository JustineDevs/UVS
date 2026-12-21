import test from "node:test";
import assert from "node:assert/strict";
import { validateActionPins } from "./check-github-action-pins.mjs";

test("accepts the approved immutable action pins", () => {
  const source = [
    "- uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820026 # v4.4.0",
  ].join("\\n");
  assert.deepEqual(validateActionPins(source, "fixture.yml"), []);
});

test("rejects a typo in an action SHA", () => {
  const source = "- uses: actions/setup-node@49933da5288caeca8642d1e84afbd3f7d6820024";
  assert.equal(validateActionPins(source, "fixture.yml").length, 1);
});
