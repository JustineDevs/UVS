import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { findCmsBuildBoundaryViolations } from "./check-cms-build-boundary.mjs";

test("accepts browser assets without server-only credentials", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "uvs-cms-build-"));
  const asset = path.join(directory, "chunk.js");
  fs.writeFileSync(asset, "const origin = 'https://preview.example.com';");
  assert.deepEqual(findCmsBuildBoundaryViolations({ assets: [asset], environment: { CMS_WEBHOOK_SECRET: "secret-value-123" } }), []);
});

test("rejects credential values in browser assets", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "uvs-cms-build-"));
  const asset = path.join(directory, "chunk.js");
  fs.writeFileSync(asset, "const value = 'secret-value-123';");
  const violations = findCmsBuildBoundaryViolations({ assets: [asset], environment: { CMS_WEBHOOK_SECRET: "secret-value-123" } });
  assert.deepEqual(violations.map(({ kind, name }) => ({ kind, name })), [{ kind: "credential-value", name: "CMS_WEBHOOK_SECRET" }]);
});
