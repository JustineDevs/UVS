import assert from "node:assert/strict";
import test from "node:test";
import { publicReadKey } from "./router.ts";

const env = { CMS_ORGANIZATION_ID: "org_preview" };

test("includes public CMS experiments in the tenant-scoped edge-read set", () => {
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/experiments"), env),
    "org_preview:/store/experiments",
  );
});

test("does not cache CMS page reads through the shared public-read set", () => {
  assert.equal(
    publicReadKey(new Request("https://worker.test/store/pages/about?locale=en"), env),
    null,
  );
});
