import test from "node:test";
import assert from "node:assert/strict";
import { insecureSecretFiles } from "./check-secret-file-permissions.mjs";

test("ignores missing sensitive environment files", () => {
  assert.deepEqual(insecureSecretFiles({ root: "/tmp/uvs-no-env-files", platform: "linux" }), []);
});

test("skips permission checks on Windows", () => {
  assert.deepEqual(insecureSecretFiles({ root: "/tmp/uvs-no-env-files", platform: "win32" }), []);
});
