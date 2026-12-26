import type { Product } from "@universal-music-store/types";

type ProductVariant = Product["variants"][number];
type SpecificationRow = [label: string, value: string];

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function withUnit(value: number | null | undefined, unit: string) {
  return value == null ? "" : `${value} ${unit}`;
}

export function buildProductSpecificationRows(
  product: Product,
  selected: ProductVariant | undefined,
): SpecificationRow[] {
  const value = (key: keyof ProductVariant) => text(selected?.[key]);
  const guitarSpecs = product.guitarSpecs;
  const guitarRows: SpecificationRow[] = guitarSpecs
    ? [
        ["Body shape", guitarSpecs.bodyShape],
        ["Body top", guitarSpecs.bodyTop],
        ["Back and sides", guitarSpecs.bodyBackAndSides],
        ["Body length", withUnit(guitarSpecs.bodyLengthMm, "mm")],
        ["Body width", withUnit(guitarSpecs.bodyWidthMm, "mm")],
        ["Body depth", withUnit(guitarSpecs.bodyDepthMm, "mm")],
        ["Cutaway", guitarSpecs.cutaway],
        ["Bracing", guitarSpecs.bracing],
        ["Neck", guitarSpecs.neckMaterial],
        ["Neck profile", guitarSpecs.neckProfile],
        ["Truss rod", guitarSpecs.trussRod],
        ["Scale length", withUnit(guitarSpecs.scaleLengthMm, "mm")],
        ["Nut width", withUnit(guitarSpecs.nutWidthMm, "mm")],
        ["Nut material", guitarSpecs.nutMaterial],
        ["Saddle material", guitarSpecs.saddleMaterial],
        ["Frets", guitarSpecs.fretCount == null ? "" : String(guitarSpecs.fretCount)],
        ["Fingerboard", guitarSpecs.fingerboardMaterial],
        ["Fingerboard radius", guitarSpecs.fingerboardRadius],
        ["Bridge", guitarSpecs.bridge],
        ["Tuners", guitarSpecs.tuners],
        ["Electronics", guitarSpecs.electronics],
        ["Pickup", guitarSpecs.pickupType],
        ["Preamp", guitarSpecs.preamp],
        ["Tuner", guitarSpecs.tuner],
        ["Battery", guitarSpecs.battery],
        ["Controls", guitarSpecs.controls],
        ["Strings", guitarSpecs.strings],
        ["String count", guitarSpecs.stringCount == null ? "" : String(guitarSpecs.stringCount)],
        ["Country of origin", guitarSpecs.countryOfOrigin],
        [
          "Case included",
          guitarSpecs.caseIncluded == null ? "" : guitarSpecs.caseIncluded ? "Yes" : "No",
        ],
        [
          "Setup included",
          guitarSpecs.setupIncluded == null ? "" : guitarSpecs.setupIncluded ? "Yes" : "No",
        ],
        ["Warranty", guitarSpecs.warranty],
        ["Included accessories", guitarSpecs.includedAccessories?.join(" · ") ?? ""],
      ].map(([label, value]) => [label, text(value)] as SpecificationRow)
    : [];

  const commerceAttributeRows: SpecificationRow[] = product.attributes
    .map(({ name, value: attributeValue }) => [name, attributeValue] as SpecificationRow)
    .filter(([, value]) => Boolean(text(value)));
  const productRows: SpecificationRow[] = [
    ["Brand", text(product.brand)],
    ["Category", text(product.category)],
    ["Material", text(product.material)],
    ["SKU", value("sku")],
    ["Barcode", value("barcode")],
    ["Instrument type", value("type")],
    ["Finish", value("finish")],
    ["Pickup config", value("pickupConfig")],
    ["Body wood", value("bodyWood")],
    ...(product.weightKg != null ? [["Weight", `${product.weightKg} kg`] as SpecificationRow] : []),
    ...(text(product.dimensionsLabel)
      ? [["Dimensions", text(product.dimensionsLabel)] as SpecificationRow]
      : []),
    ...commerceAttributeRows,
    ...(product.tags.length ? [["Tags", product.tags.join(" · ")] as SpecificationRow] : []),
    ...guitarRows,
  ];

  return productRows.filter(([, rowValue]) => Boolean(text(rowValue)));
}
