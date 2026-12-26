import assert from "node:assert/strict";
import test from "node:test";
import { parseCmsPreviewBootstrapMessage } from "./CmsPreviewBootstrapBridge";

test("accepts only bounded CMS preview bootstrap payloads", () => {
  assert.deepEqual(
    parseCmsPreviewBootstrapMessage({
      source: "cms-preview-bootstrap",
      bootstrap: "token-1",
    }),
    { source: "cms-preview-bootstrap", bootstrap: "token-1" },
  );
  assert.equal(
    parseCmsPreviewBootstrapMessage({
      source: "cms-preview-bootstrap",
      bootstrap: "x".repeat(4097),
    }),
    null,
  );
});

test("rejects messages from other bridge protocols or malformed payloads", () => {
  assert.equal(parseCmsPreviewBootstrapMessage(null), null);
  assert.equal(parseCmsPreviewBootstrapMessage({ source: "other", bootstrap: "x" }), null);
  assert.equal(
    parseCmsPreviewBootstrapMessage({ source: "cms-preview-bootstrap", bootstrap: 42 }),
    null,
  );
});
