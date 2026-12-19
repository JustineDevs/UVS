"use client";

import { useProductVariant } from "@/components/ProductVariantProvider";

export function ProductSelectedPrice({ fallback }: { fallback: number }) {
  const { variant } = useProductVariant();
  const price = variant?.price ?? fallback;
  return (
    <div
      className="inline-flex w-fit items-baseline gap-2 border-b border-outline-variant/30 pb-2"
      data-testid="pdp-price"
    >
      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant">
        {variant ? "Price" : "Starting price"}
      </span>
      <p className="font-headline text-xl font-bold tabular-nums text-primary">
        PHP {price.toLocaleString("en-PH")}
        <span className="ml-1.5 align-middle text-[10px] font-normal uppercase tracking-wider text-on-surface-variant">
          VAT incl.
        </span>
      </p>
    </div>
  );
}
