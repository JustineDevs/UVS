"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Card, CardContent } from "@universal-music-store/ui";
import type { Product } from "@universal-music-store/types";
import { BrowsePriceFreshnessCue } from "@/components/BrowsePriceFreshnessCue";
import { buildFreshnessSignature } from "@/components/browse-price-freshness";
import { QuickViewButton } from "@/components/QuickViewButton";
import { trackProductClick } from "@/lib/analytics";
import {
  isKnownUnavailableExternalImage,
  shouldUnoptimizeImage,
} from "@/lib/image-helpers";

type Props = {
  product: Product;
  /** Image rotation interval while the card is hovered (ms). */
  intervalMs?: number;
  /** Mark the first visible card as high priority when it is above the fold. */
  priority?: boolean;
  /** Give the leading item extra visual weight in a category bento grid. */
  featured?: boolean;
};

export function CatalogProductCard({
  product,
  intervalMs = 3000,
  priority = false,
  featured = false,
}: Props) {
  const urls: string[] = [];
  const compareAtPrices: number[] = [];
  for (const image of product.images) {
    if (image.imageUrl) urls.push(image.imageUrl);
  }
  const [idx, setIdx] = useState(0);
  const [brokenImageUrls, setBrokenImageUrls] = useState<Set<string>>(
    () => new Set(),
  );
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const types = [
    ...new Set(product.variants.flatMap((v) => (v.type ? [v.type] : []))),
  ].sort();
  const minPrice = Math.min(...product.variants.map((v) => v.price));
  for (const variant of product.variants) {
    if (
      typeof variant.compareAtPrice === "number" &&
      variant.compareAtPrice > 0
    ) {
      compareAtPrices.push(variant.compareAtPrice);
    }
  }
  const compareAtPrice =
    compareAtPrices.length > 0 ? Math.min(...compareAtPrices) : null;
  const isSale = compareAtPrice !== null && compareAtPrice > minPrice;

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    if (urls.length <= 1) return;
    timerRef.current = setInterval(() => {
      setIdx((i) => (i + 1) % urls.length);
    }, intervalMs);
  }, [clearTimer, intervalMs, urls.length]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const imageUrl = urls[idx] ?? urls[0];
  const imageUnavailable =
    imageUrl &&
    (isKnownUnavailableExternalImage(imageUrl) || brokenImageUrls.has(imageUrl));
  const firstVariant = product.variants[0];
  const initialInventorySignature = buildFreshnessSignature(product.variants);

  return (
    <Card className="overflow-hidden border border-outline-variant/15 bg-surface-container-lowest shadow-sm transition-shadow duration-300 hover:shadow-md">
      <div className="group relative">
        <Link
          href={`/shop/${product.slug}`}
          className="block"
          data-product-id={product.id}
          data-product-slug={product.slug}
          onClick={() =>
            trackProductClick({ slug: product.slug, id: product.id })
          }
        >
          <div
            className={`relative overflow-hidden bg-surface-container-low ${featured ? "aspect-[4/3]" : "aspect-square"}`}
            onMouseEnter={() => {
              setIdx(0);
              startTimer();
            }}
            onMouseLeave={() => {
              clearTimer();
              setIdx(0);
            }}
          >
            {isSale && (
              <div className="absolute left-3 top-3 z-20">
                <span className="rounded bg-error px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-on-error shadow-sm">
                  Sale
                </span>
              </div>
            )}
            {types.length > 0 && (
              <div className="absolute right-3 top-3 z-20 group/sizes">
                <Badge
                  variant="outline"
                  className="cursor-default select-none border-outline-variant/30 bg-surface/95 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary shadow-sm backdrop-blur-sm"
                  aria-label={`Types available: ${types.join(", ")}`}
                >
                  Types
                </Badge>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 top-full z-30 mt-2 max-w-[min(240px,70vw)] opacity-0 transition-opacity duration-200 group-hover/sizes:opacity-100"
                >
                  <span className="block rounded-md bg-primary px-3 py-2 text-left text-xs font-medium leading-relaxed text-on-primary shadow-lg">
                    {types.join(" · ")}
                  </span>
                </div>
              </div>
            )}

            {imageUrl && !imageUnavailable ? (
              <Image
                key={imageUrl}
                src={imageUrl}
                alt={`${product.name}: image ${idx + 1}`}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                className="object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                unoptimized={shouldUnoptimizeImage(imageUrl)}
                priority={priority || idx === 0}
                onError={() => {
                  setBrokenImageUrls((current) => {
                    const next = new Set(current);
                    next.add(imageUrl);
                    return next;
                  });
                }}
              />
            ) : (
              <div className="absolute inset-0 flex flex-col bg-surface-container-high p-5 text-primary">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-on-surface-variant">
                  Photo unavailable
                </span>
              </div>
            )}
          </div>
        </Link>
      </div>
      <CardContent className="p-4">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="mb-1 line-clamp-2 font-headline text-sm font-bold text-primary uppercase">
              {product.name.toUpperCase()}
            </h2>
            <p className="font-body text-xs uppercase tracking-widest text-on-surface-variant">
              {firstVariant?.finish ?? ""}
            </p>
          </div>
          <div className="min-w-0 max-w-[42%] shrink-0 text-right">
            {isSale && compareAtPrice ? (
              <span className="block text-xs font-body text-on-surface-variant line-through">
                PHP {compareAtPrice.toLocaleString("en-PH")}
              </span>
            ) : null}
            <span
              className={`block truncate font-headline text-base font-medium max-[379px]:text-sm ${isSale ? "text-error" : "text-primary"}`}
            >
              PHP {minPrice.toLocaleString("en-PH")}
            </span>
            <BrowsePriceFreshnessCue
              slug={product.slug}
              initialMinPrice={minPrice}
              initialInventorySignature={initialInventorySignature}
            />
            <span className="block text-[9px] text-on-surface-variant uppercase tracking-wider">
              VAT incl.
            </span>
          </div>
        </div>
      </CardContent>
      <div className="grid grid-cols-2 gap-2 px-4 pb-4">
        <div className="col-span-2">
          <QuickViewButton
            slug={product.slug}
            product={product}
            productId={product.id}
          />
        </div>
      </div>
    </Card>
  );
}
