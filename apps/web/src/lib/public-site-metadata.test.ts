import assert from "node:assert/strict";
import test from "node:test";
import { supportPhoneHref } from "./public-site-metadata";

test("supportPhoneHref allows bounded telephone numbers", () => {
  assert.equal(supportPhoneHref("090-638-975-81"), "tel:09063897581");
  assert.equal(supportPhoneHref("+63 (917) 123 4567"), "tel:+639171234567");
});

test("supportPhoneHref rejects URL control characters and non-phone input", () => {
  assert.equal(supportPhoneHref("javascript:alert(1)"), null);
  assert.equal(supportPhoneHref("+639171234567?x=1"), null);
  assert.equal(supportPhoneHref("0906389"), null);
});
