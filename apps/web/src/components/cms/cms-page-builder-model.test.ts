import assert from "node:assert/strict";
import test from "node:test";
import type { CmsComponentDefinition } from "@universal-music-store/platform-data";
import { createCmsComponentBlock } from "./cms-page-builder-model";

const definition: CmsComponentDefinition = {
  id: "promo-banner",
  name: "Promo banner",
  description: "A reusable promotional banner.",
  category: "sections",
  version: 1,
  structure: "section",
  markup: "<section></section>",
  styles: "",
  styleTokens: {},
  props: [
    { key: "title", label: "Title", type: "text", defaultValue: "Default" },
    { key: "tone", label: "Tone", type: "text", defaultValue: "neutral" },
  ],
  slots: [{ name: "content", label: "Content" }],
  variants: [
    { id: "default", label: "Default", props: { title: "Default variant" } },
    { id: "sale", label: "Sale", props: { title: "Sale variant", tone: "sale" } },
  ],
  defaultVariantId: "default",
};

test("CMS component factory applies defaults, selected variant, and slots", () => {
  const block = createCmsComponentBlock(definition, "sale", "block-1");
  assert.deepEqual(block, {
    id: "block-1",
    type: "promo_banner",
    componentId: "promo-banner",
    variantId: "sale",
    props: {
      eyebrow: "",
      title: "Sale variant",
      body: "",
      href: "/shop",
      ctaLabel: "Shop now",
      tone: "sale",
    },
    slots: {},
  });
});

test("CMS component factory uses the definition default variant", () => {
  const block = createCmsComponentBlock(definition, undefined, "block-2");
  assert.equal(block.variantId, "default");
  assert.equal(block.props.title, "Default variant");
});

test("CMS component factory does not create slots for leaf components", () => {
  const leaf = { ...definition, id: "leaf", slots: [] };
  assert.equal(createCmsComponentBlock(leaf, "default", "block-3").slots, undefined);
});
