import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCmsDomAttribute, normalizeCmsDomStyle } from "./cms-dom-edit";

test("normalizes the inspector font-color alias to native CSS color", () => {
  assert.equal(normalizeCmsDomStyle("style.font-color", "#e11d48"), "style.color");
  assert.equal(normalizeCmsDomStyle("style.color", "#e11d48"), "style.color");
  assert.equal(normalizeCmsDomStyle("style.font-family", "Inter, sans-serif"), "style.font-family");
  assert.equal(normalizeCmsDomStyle("style.background-image", "url(/image.jpg)"), null);
  assert.equal(normalizeCmsDomStyle("style.color", "red; background: url(x)"), null);
});

test("normalizes only safe inspector DOM attributes", () => {
  assert.equal(normalizeCmsDomAttribute("attribute.aria-label", "Hero"), "attribute.aria-label");
  assert.equal(normalizeCmsDomAttribute("attribute.CLASS", "hero"), "attribute.class");
  assert.equal(normalizeCmsDomAttribute("attribute.onclick", "alert(1)"), null);
  assert.equal(normalizeCmsDomAttribute("attribute.role", "x".repeat(201)), null);
});
