"use client";

import type { Product } from "@universal-music-store/types";
import { ChevronDown } from "lucide-react";
import { useProductVariant } from "@/components/ProductVariantProvider";

/** Renders specifications separately without duplicating the details stack. */
export function ProductSpecifications({ product }: { product: Product }) {
  const { variant } = useProductVariant();
  const selected = variant ?? product.variants[0];
  const value = (key: keyof NonNullable<typeof selected>) =>
    typeof selected?.[key] === "string" ? selected[key].trim() : "";
  const guitarSpecs = product.guitarSpecs;
  const guitarRows: Array<[string, string]> = guitarSpecs
    ? ([
        ["Body shape", guitarSpecs.bodyShape],
        ["Body top", guitarSpecs.bodyTop],
        ["Back and sides", guitarSpecs.bodyBackAndSides],
        [
          "Body length",
          guitarSpecs.bodyLengthMm != null
            ? `${guitarSpecs.bodyLengthMm} mm`
            : "",
        ],
        [
          "Body width",
          guitarSpecs.bodyWidthMm != null
            ? `${guitarSpecs.bodyWidthMm} mm`
            : "",
        ],
        [
          "Body depth",
          guitarSpecs.bodyDepthMm != null
            ? `${guitarSpecs.bodyDepthMm} mm`
            : "",
        ],
        ["Cutaway", guitarSpecs.cutaway],
        ["Bracing", guitarSpecs.bracing],
        ["Neck", guitarSpecs.neckMaterial],
        ["Neck profile", guitarSpecs.neckProfile],
        ["Truss rod", guitarSpecs.trussRod],
        [
          "Scale length",
          guitarSpecs.scaleLengthMm != null
            ? `${guitarSpecs.scaleLengthMm} mm`
            : "",
        ],
        [
          "Nut width",
          guitarSpecs.nutWidthMm != null ? `${guitarSpecs.nutWidthMm} mm` : "",
        ],
        ["Nut material", guitarSpecs.nutMaterial],
        ["Saddle material", guitarSpecs.saddleMaterial],
        [
          "Frets",
          guitarSpecs.fretCount != null ? String(guitarSpecs.fretCount) : "",
        ],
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
        [
          "String count",
          guitarSpecs.stringCount != null
            ? String(guitarSpecs.stringCount)
            : "",
        ],
        ["Country of origin", guitarSpecs.countryOfOrigin],
        [
          "Case included",
          guitarSpecs.caseIncluded == null
            ? ""
            : guitarSpecs.caseIncluded
              ? "Yes"
              : "No",
        ],
        [
          "Setup included",
          guitarSpecs.setupIncluded == null
            ? ""
            : guitarSpecs.setupIncluded
              ? "Yes"
              : "No",
        ],
        ["Warranty", guitarSpecs.warranty],
        [
          "Included accessories",
          guitarSpecs.includedAccessories?.join(" · ") ?? "",
        ],
      ].filter(([, value]) => Boolean(value)) as Array<[string, string]>)
    : [];
  const commerceAttributeRows: Array<[string, string]> = product.attributes
    .map(({ name, value }) => [name, value] as [string, string])
    .filter(([, value]) => Boolean(value.trim()));
  const productRows: Array<[string, string]> = [
    ["Brand", product.brand?.trim() ?? ""],
    ["Category", product.category?.trim() ?? ""],
    ["Material", product.material?.trim() ?? ""],
    ["SKU", value("sku")],
    ["Barcode", value("barcode")],
    ["Instrument type", value("type")],
    ["Finish", value("finish")],
    ["Pickup config", value("pickupConfig")],
    ["Body wood", value("bodyWood")],
    ...(product.weightKg != null
      ? [["Weight", `${product.weightKg} kg`] as [string, string]]
      : []),
    ...(product.dimensionsLabel?.trim()
      ? [["Dimensions", product.dimensionsLabel.trim()] as [string, string]]
      : []),
    ...commerceAttributeRows,
    ...(product.tags.length ? [["Tags", product.tags.join(" · ")] as [string, string]] : []),
    ...guitarRows,
  ].filter(([, value]) => Boolean(value.trim())) as Array<[string, string]>;

  return (
    <details className="group py-5" data-pdp-section="specifications" open>
      <summary className="flex cursor-pointer list-none items-center justify-between">
        <span className="text-sm font-bold uppercase tracking-wider">
          Specifications
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="pt-4">
        {productRows.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-low/30">
            <table className="w-full text-left text-sm">
              <tbody className="divide-y divide-outline-variant/10">
                {productRows.map(([label, value]) => (
                  <tr key={label}>
                    <th className="w-44 px-4 py-3 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                      {label}
                    </th>
                    <td className="px-4 py-3 text-on-surface">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {productRows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-outline-variant/30 px-4 py-3 text-sm leading-relaxed text-on-surface-variant">
            Product details will appear here once the instrument
            details are confirmed.
          </p>
        ) : null}
      </div>
    </details>
  );
}
