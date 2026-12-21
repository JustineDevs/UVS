"use client";

import Image from "next/image";
import type { CartLine } from "@/lib/cart";
import { StarterKitItems } from "@/components/ProductStarterKit";
import {
  isKnownUnavailableExternalImage,
  shouldUnoptimizeImage,
} from "@/lib/image-helpers";
import { normalizeCurrencyCode } from "@/lib/catalog-money";

type CheckoutLineItemsProps = {
  lines: CartLine[];
  includedItems: string[];
  onQuantityChange: (_variantId: string, _quantity: number) => void;
};

function money(value: number, currency: string): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: normalizeCurrencyCode(currency),
  }).format(value);
}

export function CheckoutLineItems({
  lines,
  includedItems,
  onQuantityChange,
}: CheckoutLineItemsProps): React.ReactElement {
  return (
    <>
      <div className="mt-5 divide-y divide-outline-variant/20">
        {lines.map((line) => {
          const thumbnail = line.thumbnail?.trim();
          const showThumbnail = Boolean(
            thumbnail && !isKnownUnavailableExternalImage(thumbnail),
          );
          return (
            <div
              className="flex items-center justify-between gap-4 rounded-2xl border border-outline-variant/15 bg-surface-container-lowest px-3 py-3"
              key={line.variantId}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-surface-container-low">
                  {showThumbnail ? (
                    <Image
                      alt=""
                      className="object-cover"
                      fill
                      sizes="64px"
                      src={thumbnail!}
                      unoptimized={shouldUnoptimizeImage(thumbnail)}
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      Item
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-primary">
                    {line.name || line.variantId}
                  </p>
                  <p className="text-sm text-on-surface-variant">
                    {money(line.price, line.currencyCode ?? "PHP")}
                  </p>
                </div>
              </div>
              <input
                aria-label={`Quantity for ${line.name || line.variantId}`}
                className="w-20 rounded border border-outline-variant/30 px-3 py-2"
                min={1}
                max={99}
                type="number"
                value={line.quantity}
                onChange={(event) => {
                  const nextQuantity = event.currentTarget.valueAsNumber;
                  if (!Number.isFinite(nextQuantity)) return;
                  onQuantityChange(
                    line.variantId,
                    Math.max(1, Math.min(99, Math.floor(nextQuantity))),
                  );
                }}
              />
            </div>
          );
        })}
      </div>
      {includedItems.length ? (
        <section
          className="mt-5 rounded-2xl bg-surface-container-low p-4"
          aria-labelledby="checkout-starter-kit"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2
              id="checkout-starter-kit"
              className="text-sm font-bold text-primary"
            >
              Your starter kit is included
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant">
              Confirmed
            </span>
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
            The essentials to help you start playing right away.
          </p>
          <div className="mt-3">
            <StarterKitItems items={includedItems} />
          </div>
        </section>
      ) : null}
      {!lines.length ? (
        <p className="py-6 text-sm text-on-surface-variant">
          Your bag is empty.
        </p>
      ) : null}
    </>
  );
}
