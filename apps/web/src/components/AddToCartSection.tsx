"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@universal-music-store/types";
import { addCartLine, type CartLine } from "@/lib/cart";
import { BackInStockNotify } from "@/components/BackInStockNotify";
import { useHydrated } from "@/lib/use-hydrated";
import { trackAddToCart } from "@/lib/analytics";
import {
  findSellableVariantForOptions,
  isVariantSellable,
  useProductVariant,
} from "@/components/ProductVariantProvider";
import { getProductStarterKit } from "@/components/ProductStarterKit";

export function AddToCartSection({
  product,
  testId = "pdp-add-to-bag",
  compact = false,
  onAdded,
}: {
  product: Product;
  testId?: string;
  compact?: boolean;
  onAdded?: (_destination: "/cart" | "/checkout") => void;
}) {
  const router = useRouter();
  const clientReady = useHydrated();
  const [quantity, setQuantity] = useState(1);
  const { types, finishes } = useMemo(() => {
    const typeSet = new Set<string>();
    const finishSet = new Set<string>();
    for (const variant of product.variants) {
      if (variant.type) typeSet.add(variant.type);
      if (variant.finish) finishSet.add(variant.finish);
    }
    return { types: [...typeSet].sort(), finishes: [...finishSet].sort() };
  }, [product.variants]);
  const { variant, selectVariant, isVariantAvailable } = useProductVariant();
  const type = variant?.type ?? "";
  const finish = variant?.finish ?? "";

  const finishesForType = useMemo(() => {
    const finishes = new Set<string>();
    for (const variant of product.variants) {
      if (
        variant.type === type &&
        isVariantSellable(variant) &&
        isVariantAvailable(variant.id)
      ) {
        finishes.add(variant.finish);
      }
    }
    return finishes;
  }, [isVariantAvailable, product.variants, type]);

  const LOW_STOCK_THRESHOLD = 5;
  const stockQty =
    variant?.manageInventory && typeof variant.inventoryQuantity === "number"
      ? variant.inventoryQuantity
      : null;
  const isLowStock =
    stockQty !== null && stockQty > 0 && stockQty <= LOW_STOCK_THRESHOLD;
  const isOutOfStock =
    variant !== undefined &&
    (!isVariantSellable(variant) || !isVariantAvailable(variant.id));
  const allVariantsOos =
    product.variants.length > 0 &&
    product.variants.every(
      (v) => !isVariantSellable(v) || !isVariantAvailable(v.id),
    );

  function handlePurchase(destination: "/cart" | "/checkout") {
    if (!variant) return;
    const thumb = product.images.find((image) => image.imageUrl?.trim())?.imageUrl;
    const line: CartLine = {
      variantId: variant.id,
      quantity,
      slug: product.slug,
      name: product.name,
      sku: variant.sku,
      type: variant.type,
      finish: variant.finish,
      price: variant.price,
      ...(variant.currencyCode ? { currencyCode: variant.currencyCode } : {}),
      ...(thumb ? { thumbnail: thumb } : {}),
      ...(getProductStarterKit(product).length
        ? { includedItems: getProductStarterKit(product) }
        : {}),
    };
    addCartLine(line);
    trackAddToCart({
      slug: product.slug,
      id: product.id,
      variantId: variant.id,
      price: variant.price,
      quantity,
      name: product.name,
      currencyCode: variant.currencyCode,
    });
    if (onAdded) {
      onAdded(destination);
    } else {
      router.push(destination);
    }
  }

  if (allVariantsOos) {
    return (
      <div className="space-y-6">
        <p className="text-sm font-medium text-on-surface-variant">
          This product is currently out of stock.
        </p>
        <BackInStockNotify productId={product.id} productSlug={product.slug} />
      </div>
    );
  }

  return (
    <div className={compact ? "space-y-5" : "space-y-10"}>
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
            {types.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  const next = findSellableVariantForOptions(product, {
                    type: t,
                  });
                  if (next && !isVariantAvailable(next.id)) return;
                  if (next) selectVariant(next.id);
                }}
                className={`${compact ? "py-2.5" : "py-3"} text-sm font-medium transition-colors ${
                  type === t
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-low hover:bg-surface-container-high"
                }`}
                aria-pressed={type === t}
              >
                {t}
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
            {finishes.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  const next = findSellableVariantForOptions(product, {
                    type,
                    finish: f,
                  });
                  if (next && !isVariantAvailable(next.id)) return;
                  if (next) selectVariant(next.id);
                }}
                disabled={!finishesForType.has(f)}
                className={`${compact ? "py-2.5" : "py-3"} text-sm font-medium transition-colors ${
                  finish === f
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-low hover:bg-surface-container-high"
                }`}
                aria-pressed={finish === f}
                aria-disabled={!finishesForType.has(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {isLowStock && stockQty !== null && (
        <p className="text-sm font-medium text-error" role="alert">
          Only {stockQty} left in stock
        </p>
      )}
      {isOutOfStock && (
        <p className="text-sm font-medium text-on-surface-variant" role="alert">
          Out of stock
        </p>
      )}

      <div
        className={`flex items-center justify-between gap-3 ${compact ? "pt-1" : "py-2"}`}
      >
        <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
          Quantity
        </span>
        <div className="flex items-center rounded border border-outline-variant/30">
          <button
            type="button"
            className="grid size-9 place-items-center text-lg hover:bg-surface-container-low disabled:opacity-40"
            onClick={() => setQuantity((value) => Math.max(1, value - 1))}
            disabled={quantity <= 1}
            aria-label="Decrease quantity"
          >
            −
          </button>
          <span
            className="min-w-8 text-center text-sm tabular-nums"
            aria-live="polite"
          >
            {quantity}
          </span>
          <button
            type="button"
            className="grid size-9 place-items-center text-lg hover:bg-surface-container-low"
            onClick={() => setQuantity((value) => Math.min(99, value + 1))}
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>
      </div>

      <div
        className={
          compact
            ? "grid grid-cols-1 gap-3 pt-2"
            : "flex flex-col gap-3 pt-2 min-[400px]:flex-row min-[400px]:items-stretch"
        }
      >
        <button
          type="button"
          data-testid={testId}
          data-client-ready={clientReady ? "true" : "false"}
          disabled={!clientReady || !variant || isOutOfStock}
          onClick={() => handlePurchase("/cart")}
          className={`${compact ? "min-h-11 py-3" : "min-h-[52px] py-4"} w-full flex-1 px-4 bg-primary text-on-primary font-headline font-bold tracking-tight rounded text-center hover:opacity-90 active:scale-[0.99] transition-[transform,opacity] duration-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100`}
        >
          {isOutOfStock
            ? "Out of stock"
            : compact
              ? "Add to bag"
              : "Add to bag and checkout"}
        </button>
        <button
          type="button"
          disabled={!clientReady || !variant || isOutOfStock}
          onClick={() => handlePurchase("/checkout")}
          className={`${compact ? "min-h-11 py-3" : "min-h-[52px] py-4"} w-full flex-1 rounded bg-surface-container-low px-4 text-center font-headline font-bold tracking-tight text-primary transition-colors hover:bg-primary hover:text-on-primary disabled:cursor-not-allowed disabled:opacity-40`}
        >
          Buy now
        </button>
      </div>
    </div>
  );
}
