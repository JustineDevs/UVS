"use client";

import type { Product } from "@universal-music-store/types";
import { ChevronDown } from "lucide-react";
import { useProductVariant } from "@/components/ProductVariantProvider";
import { buildProductSpecificationRows } from "@/components/product-specification-rows";

/** Renders specifications separately without duplicating the details stack. */
export function ProductSpecifications({ product }: { product: Product }) {
  const { variant } = useProductVariant();
  const selected = variant ?? product.variants[0];
  const productRows = buildProductSpecificationRows(product, selected);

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
