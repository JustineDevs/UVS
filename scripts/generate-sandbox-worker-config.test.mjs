import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { renderSandboxWorkerConfig, validateSandboxHyperdriveId } from "./generate-sandbox-worker-config.mjs";

const template = readFileSync("workers/backend/wrangler.preview-sandbox.jsonc", "utf8");
const dedicatedId = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

test("sandbox Worker config requires a dedicated Hyperdrive binding", () => {
  assert.equal(validateSandboxHyperdriveId(dedicatedId), dedicatedId);
  assert.throws(() => validateSandboxHyperdriveId("670f984853514e0ea8f61aa4956d2155"), /dedicated/);
  assert.throws(() => validateSandboxHyperdriveId("not-a-hyperdrive-id"), /invalid/);
});

test("sandbox Worker config cannot inherit shared Worker origins", () => {
  const rendered = renderSandboxWorkerConfig(template, dedicatedId);
  assert.match(rendered, /uvs-backend-preview-sandbox\.pcg0255\.workers\.dev/);
  assert.doesNotMatch(rendered, /uvs-backend-preview\.pcg0255\.workers\.dev|uvs-backend-production\.pcg0255\.workers\.dev/);
  assert.doesNotMatch(rendered, /__UVS_SANDBOX_HYPERDRIVE_ID__/);
});

test("sandbox Worker config keeps order creation and mutation profile explicit", () => {
  const rendered = renderSandboxWorkerConfig(template, dedicatedId);
  assert.match(rendered, /"PANCAKE_ORDER_CREATION_ENABLED": "true"/);
  assert.match(rendered, /"UVS_STRESS_PROFILE": "sandbox-mutation"/);
  assert.match(rendered, /"UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED": "1"/);
});
