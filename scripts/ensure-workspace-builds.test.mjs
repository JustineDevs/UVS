import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { requiredPackageNeedsBuild } = require("./ensure-workspace-builds.cjs");

function fixture(output) {
  const directory = mkdtempSync(join(tmpdir(), "uvs-workspace-build-") );
  const input = join(directory, "src");
  mkdirSync(input);
  const source = join(input, "index.ts");
  writeFileSync(source, "export const value = 1;\n");
  const outputPath = join(directory, "index.js");
  if (output !== undefined) {
    writeFileSync(outputPath, output);
    const future = new Date(Date.now() + 5_000);
    utimesSync(outputPath, future, future);
  }
  return { directory, output: outputPath, inputs: [source], moduleFormat: "esm" };
}

test("rebuilds an ESM package when a newer CommonJS artifact is present", () => {
  const required = fixture("Object.defineProperty(exports, \"__esModule\", { value: true });\n");
  try {
    assert.equal(requiredPackageNeedsBuild(required), true);
  } finally {
    rmSync(required.directory, { recursive: true, force: true });
  }
});

test("accepts a current ESM artifact when it is newer than its inputs", () => {
  const required = fixture("export const value = 1;\n");
  try {
    assert.equal(requiredPackageNeedsBuild(required), false);
  } finally {
    rmSync(required.directory, { recursive: true, force: true });
  }
});
