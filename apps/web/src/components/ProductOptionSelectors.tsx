"use client";

import type { Product } from "@universal-music-store/types";
import { findSellableVariantForOptions } from "@/components/ProductVariantProvider";

type ProductOptionSelectorsProps = {
  product: Product;
  types: string[];
  finishes: string[];
  finishesForType: Set<string>;
  selectedType: string;
  selectedFinish: string;
  compact: boolean;
  isVariantAvailable: (_variantId: string) => boolean;
  selectVariant: (_variantId: string) => void;
};

export function ProductOptionSelectors({
  product,
  types,
  finishes,
  finishesForType,
  selectedType,
  selectedFinish,
  compact,
  isVariantAvailable,
  selectVariant,
}: ProductOptionSelectorsProps): React.ReactElement {
  return (
    <>
      {types.length ? (
        <div className={compact ? "space-y-2" : "space-y-4"}>
          <div className="flex justify-between items-end">
            <p className="text-xs font-label font-bold uppercase tracking-wider">
              Type
            </p>
            <span className="text-xs font-label text-on-surface-variant">
              Select one
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {types.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  const next = findSellableVariantForOptions(product, { type });
                  if (next && !isVariantAvailable(next.id)) return;
                  if (next) selectVariant(next.id);
                }}
                className={`${compact ? "py-2.5" : "py-3"} text-sm font-medium transition-colors ${
                  selectedType === type
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-low hover:bg-surface-container-high"
                }`}
                aria-pressed={selectedType === type}
              >
                {type}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {finishes.length ? (
        <div className={compact ? "space-y-2" : "space-y-4"}>
          <div className="flex justify-between items-end">
            <p className="text-xs font-label font-bold uppercase tracking-wider">
              Finish
            </p>
            <span className="text-xs font-label text-on-surface-variant">
              Select one
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {finishes.map((finish) => {
              const available = finishesForType.has(finish);
              return (
                <button
                  key={finish}
                  type="button"
                  onClick={() => {
                    const next = findSellableVariantForOptions(product, {
                      type: selectedType,
                      finish,
                    });
                    if (next && !isVariantAvailable(next.id)) return;
                    if (next) selectVariant(next.id);
                  }}
                  disabled={!available}
                  className={`${compact ? "py-2.5" : "py-3"} text-sm font-medium transition-colors ${
                    selectedFinish === finish
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-low hover:bg-surface-container-high"
                  }`}
                  aria-pressed={selectedFinish === finish}
                  aria-disabled={!available}
                >
                  {finish}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </>
  );
}
