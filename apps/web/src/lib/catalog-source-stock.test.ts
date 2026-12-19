import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  catalogProductFromSourceRaw,
  sourceProductRawHasSellableVariant,
  sourceVariantRawIsSellable,
} from "./catalog-source-mapper";

describe("sourceVariantRawIsSellable", () => {
  it("treats manage_inventory false as always sellable", () => {
    assert.equal(
      sourceVariantRawIsSellable({
        manage_inventory: false,
        inventory_quantity: 0,
      }),
      true,
    );
  });

  it("requires positive inventory_quantity when manage_inventory true", () => {
    assert.equal(
      sourceVariantRawIsSellable({
        manage_inventory: true,
        inventory_quantity: 3,
      }),
      true,
    );
    assert.equal(
      sourceVariantRawIsSellable({
        manage_inventory: true,
        inventory_quantity: 0,
      }),
      false,
    );
    assert.equal(
      sourceVariantRawIsSellable({
        manage_inventory: true,
        inventory_quantity: null,
      }),
      true,
    );
    assert.equal(
      sourceVariantRawIsSellable({
        manage_inventory: true,
      }),
      true,
    );
  });

  it("is optimistic when manage_inventory is undefined and quantity absent", () => {
    assert.equal(sourceVariantRawIsSellable({}), true);
  });

  it("is optimistic when manage_inventory is true but quantity is omitted in the Store API payload", () => {
    assert.equal(
      sourceVariantRawIsSellable({ manage_inventory: true }),
      true,
    );
  });

  it("uses numeric quantity when present even if manage_inventory undefined", () => {
    assert.equal(
      sourceVariantRawIsSellable({ inventory_quantity: 0 }),
      false,
    );
    assert.equal(
      sourceVariantRawIsSellable({ inventory_quantity: 1 }),
      true,
    );
  });

  it("uses numeric quantity when manage_inventory is null", () => {
    assert.equal(
      sourceVariantRawIsSellable({ manage_inventory: null, inventory_quantity: 2 }),
      true,
    );
    assert.equal(
      sourceVariantRawIsSellable({ manage_inventory: null, inventory_quantity: 0 }),
      false,
    );
  });
});

describe("sourceProductRawHasSellableVariant", () => {
  it("is true when variants are missing stock quantities", () => {
    assert.equal(
      sourceProductRawHasSellableVariant({
        variants: [
          { manage_inventory: true, inventory_quantity: null },
          { manage_inventory: true, inventory_quantity: null },
        ],
      }),
      true,
    );
  });

  it("is true when any variant is sellable", () => {
    assert.equal(
      sourceProductRawHasSellableVariant({
        variants: [
          { manage_inventory: true, inventory_quantity: 0 },
          { manage_inventory: true, inventory_quantity: 2 },
        ],
      }),
      true,
    );
  });
});

describe("catalogProductFromSourceRaw", () => {
  it("keeps product, image, and variant identity canonical", () => {
    const p = catalogProductFromSourceRaw({
      id: "prod_canonical",
      handle: "studio-guitar",
      title: "Studio Guitar",
      images: [{ id: "img_1", url: "https://cdn.example.test/guitar.jpg" }],
      variants: [{ id: "var_1", manage_inventory: false }],
    });
    assert.ok(p);
    assert.equal(p!.id, "prod_canonical");
    assert.equal(p!.images[0]?.productId, p!.id);
    assert.equal(p!.variants[0]?.productId, p!.id);
  });

  it("rejects catalog records without a source product id", () => {
    assert.equal(
      catalogProductFromSourceRaw({
        title: "Unidentifiable product",
        variants: [{ id: "var_1", manage_inventory: false }],
      }),
      null,
    );
  });

  it("preserves catalog image alt text in the PDP gallery", () => {
    const p = catalogProductFromSourceRaw({
      id: "prod_gallery",
      title: "Studio Guitar",
      images: [{ id: "img_1", url: "https://cdn.example.test/guitar.jpg", alt_text: "Natural finish guitar front" }],
      variants: [{ id: "var_gallery", manage_inventory: false }],
    });
    assert.ok(p);
    assert.equal(p!.images[0]?.altText, "Natural finish guitar front");
    assert.deepEqual(p!.gallerySlides[0], {
      kind: "image",
      url: "https://cdn.example.test/guitar.jpg",
      altText: "Natural finish guitar front",
    });
  });

  it("maps typed product metadata without inventing missing fields", () => {
    const p = catalogProductFromSourceRaw({
      id: "prod_audio",
      title: "Studio Guitar",
      handle: "studio-guitar",
      metadata: {
        guitar_specs_json: JSON.stringify({ bodyShape: "Dreadnought", fretCount: 20 }),
        audio_demos_json: JSON.stringify([{ url: "/media/clean.mp3", title: "Clean tone" }]),
        trust_content_json: JSON.stringify({ conditionGrade: "New", includedAccessories: ["Gig bag"] }),
      },
      variants: [{
        id: "var_audio",
        manage_inventory: false,
        calculated_price: { calculated_amount: 10000 },
      }],
    });
    assert.ok(p);
    assert.deepEqual(p!.guitarSpecs, { bodyShape: "Dreadnought", fretCount: 20 });
    assert.deepEqual(p!.audioDemos, [{ url: "/media/clean.mp3", title: "Clean tone" }]);
    assert.deepEqual(p!.trustContent, { conditionGrade: "New", includedAccessories: ["Gig bag"] });
  });

  it("maps the direct POS starter_kit metadata field", () => {
    const p = catalogProductFromSourceRaw({
      id: "prod_kit",
      title: "Starter Guitar",
      metadata: { starter_kit: ["Bag", "Capo", "Bag"] },
      variants: [{ id: "var_kit", manage_inventory: false, calculated_price: { calculated_amount: 10000 } }],
    });
    assert.ok(p);
    assert.deepEqual(p!.trustContent?.includedAccessories, ["Bag", "Capo"]);
  });

  it("returns null when every variant is out of stock", () => {
    const raw = {
      id: "prod_1",
      title: "Guitar",
      handle: "guitar",
      variants: [
        {
          id: "var_1",
          manage_inventory: true,
          inventory_quantity: 0,
          options: [],
          calculated_price: { calculated_amount: 10000 },
        },
      ],
    };
    assert.equal(catalogProductFromSourceRaw(raw), null);
  });

  it("keeps only in-stock variants", () => {
    const raw = {
      id: "prod_1",
      title: "Guitar",
      handle: "guitar",
      variants: [
        {
          id: "var_oos",
          manage_inventory: true,
          inventory_quantity: 0,
          options: [{ option: { title: "Type" }, value: "Electric" }],
          calculated_price: { calculated_amount: 10000 },
        },
        {
          id: "var_ok",
          manage_inventory: true,
          inventory_quantity: 5,
          options: [{ option: { title: "Type" }, value: "Acoustic" }],
          calculated_price: { calculated_amount: 10000 },
        },
      ],
    };
    const p = catalogProductFromSourceRaw(raw);
    assert.ok(p);
    assert.equal(p!.variants.length, 1);
    assert.equal(p!.variants[0]!.id, "var_ok");
  });
});
