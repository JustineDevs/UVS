import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { createStateMatrixCollection } from "./bruno-local-runtime.mjs";

test("generated Bruno state-matrix environments use injected local fixtures", async () => {
  const localEnv = new Map([
    ["HITPAY_SALT", "test-hitpay-salt"],
    ["PANCAKE_POS_API_KEY", "test-pancake-token"],
    ["DEFAULT_ORGANIZATION_ID", "uvs-preview"],
    ["STATE_MATRIX_VARIANT_ID", "test-variant"],
  ]);
  const generated = await createStateMatrixCollection(localEnv);

  try {
    const environment = readFileSync(`${generated.path}/environments/local.bru`, "utf8");
    assert.match(environment, /hitpaySalt: test-hitpay-salt/);
    assert.match(environment, /pancakeWebhookToken: test-pancake-token/);
    assert.doesNotMatch(environment, /hitpaySalt:\s*CHANGE_ME_LOCAL_/);
    assert.doesNotMatch(environment, /pancakeWebhookToken:\s*CHANGE_ME_LOCAL_/);
    assert.doesNotMatch(environment, /vars:secret\s*\[/);
  } finally {
    generated.cleanup();
  }
});
