import assert from "node:assert/strict";
import test from "node:test";

import robots from "./robots";

test("robots keeps private checkout and account routes out of indexing", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
  const disallowed = rules.flatMap((rule) => {
    const value = rule.disallow;
    return Array.isArray(value) ? value : value ? [value] : [];
  });

  assert.ok(disallowed.includes("/checkout"));
  assert.ok(disallowed.includes("/account"));
  assert.ok(disallowed.includes("/maintenance"));
  assert.ok(disallowed.includes("/search"));
  assert.ok(disallowed.includes("/preferences"));
});
