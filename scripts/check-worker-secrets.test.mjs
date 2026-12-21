import test from "node:test";
import assert from "node:assert/strict";
import { missingWorkerSecrets } from "./check-worker-secrets.mjs";

test("worker secret inventory identifies missing names without inspecting values", () => {
  assert.deepEqual(
    missingWorkerSecrets([
      { name: "HITPAY_API_KEY", type: "secret_text" },
      { name: "HITPAY_SALT", type: "secret_text" },
      { name: "JWT_SECRET", type: "secret_text" },
    ], ["HITPAY_API_KEY", "HITPAY_SALT", "AUTH_SECRET", "JWT_SECRET"]),
    ["AUTH_SECRET"],
  );
});

test("worker secret inventory accepts a complete required-name set", () => {
  assert.deepEqual(missingWorkerSecrets([{ name: "A" }, { name: "B" }], ["A", "B"]), []);
});
