import test from "node:test";
import assert from "node:assert/strict";
import {
  buildJsonLdProduct,
  buildPageMetadata,
  canonicalUrl,
  normalizeMetaDescription,
  serializeJsonLd,
} from "./seo";

test("serializeJsonLd escapes HTML-sensitive JSON-LD characters", () => {
  const serialized = serializeJsonLd({ description: "</script><script>alert(1)</script> &  " });
  assert.equal(serialized.includes("</script>"), false);
  assert.equal(serialized.includes("\\u003c/script\\u003e"), true);
  assert.equal(serialized.includes("\\u0026"), true);
  assert.equal(serialized.includes("\\u2028"), true);
  assert.equal(serialized.includes("\\u2029"), true);
});

test("normalizes descriptions for search snippets and social cards", () => {
  const normalized = normalizeMetaDescription(`${"A useful product description ".repeat(20)}   `);
  assert.ok(normalized);
  assert.ok(normalized.length <= 160);
  assert.equal(normalized.endsWith("…"), true);
  assert.equal(normalizeMetaDescription("   "), undefined);
});

test("buildPageMetadata keeps canonical and noindex directives in one contract", () => {
  const metadata = buildPageMetadata({
    title: "Shop music instruments",
    description: "A clear description",
    path: "/shop",
    noindex: true,
  });
  assert.equal(metadata.alternates?.canonical, canonicalUrl("/shop"));
  assert.deepEqual(metadata.robots, {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  });
});

test("product JSON-LD carries merchant, image, identifier, and POS metadata", () => {
  const schema = buildJsonLdProduct({
    name: "Studio Guitar",
    slug: "studio-guitar-p1",
    description: "A guitar for daily practice.",
    category: "Guitars",
    brand: "Universal",
    material: "Spruce",
    attributes: [{ name: "Finish", value: "Natural" }],
    images: [{ imageUrl: "/product.jpg" }],
    variants: [{
      price: 2991,
      sku: "GTR-1",
      barcode: "123456789012",
      isActive: true,
      manageInventory: true,
      inventoryQuantity: 4,
    }],
  });
  assert.equal(schema.sku, "GTR-1");
  assert.equal(schema.gtin, "123456789012");
  assert.deepEqual(schema.image, [canonicalUrl("/product.jpg")]);
  assert.equal((schema.offers as { price: string }).price, "2991");
  assert.equal((schema.additionalProperty as Array<{ name: string }>)[0].name, "Material");

  const invalidIdentifierSchema = buildJsonLdProduct({
    name: "Studio Guitar",
    slug: "studio-guitar-p1",
    description: null,
    category: null,
    images: [],
    variants: [{ price: 2991, barcode: "POS-123" }],
  });
  assert.equal("gtin" in invalidIdentifierSchema, false);
});
