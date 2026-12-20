"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ArrowUpRight, X } from "lucide-react";
import type { Product } from "@universal-music-store/types";
import { AddToCartSection } from "@/components/AddToCartSection";
import { ProductVariantProvider } from "@/components/ProductVariantProvider";
import { minVariantPrice } from "@/lib/catalog-source-mapper";
import {
  isKnownUnavailableExternalImage,
  shouldUnoptimizeImage,
} from "@/lib/image-helpers";

type ProductDetailRow = [label: string, value: string];

function formatProductDetails(product: Product): ProductDetailRow[] {
  const specs = product.guitarSpecs;
  const rows: ProductDetailRow[] = [
    ["Brand", product.brand?.trim() ?? ""],
    ["Instrument", specs?.instrumentType ?? product.category ?? ""],
    ["Body shape", specs?.bodyShape ?? ""],
    ["Body top", specs?.bodyTop ?? ""],
    ["Back and sides", specs?.bodyBackAndSides ?? ""],
    ["Body wood", product.variants[0]?.bodyWood ?? ""],
    ["Neck", specs?.neckMaterial ?? ""],
    ["Neck profile", specs?.neckProfile ?? ""],
    [
      "Scale length",
      specs?.scaleLengthMm != null ? `${specs.scaleLengthMm} mm` : "",
    ],
    ["Nut width", specs?.nutWidthMm != null ? `${specs.nutWidthMm} mm` : ""],
    ["Fingerboard", specs?.fingerboardMaterial ?? ""],
    ["Frets", specs?.fretCount != null ? String(specs.fretCount) : ""],
    ["Bridge", specs?.bridge ?? ""],
    ["Tuners", specs?.tuners ?? ""],
    ["Electronics", specs?.electronics ?? ""],
    ["Pickup", specs?.pickupType ?? ""],
    ["Strings", specs?.strings ?? ""],
    [
      "Included",
      specs?.includedAccessories?.join(" · ") ??
        (specs?.caseIncluded ? "Case included" : ""),
    ],
    ...product.attributes.map(({ name, value }) => [name, value] as ProductDetailRow),
  ];

  return rows.filter(([, value]) => Boolean(value.trim()));
}

export function ProductQuickViewModal({
  slug,
  fallbackProduct,
  open,
  onOpenChange,
}: {
  slug: string;
  fallbackProduct?: Product;
  open: boolean;
  onOpenChange: (_open: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const specsHeadingId = useId();
  const [loadedProduct, setLoadedProduct] = useState<{ slug: string; product: Product } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Keep the quick view usable in embedded browsers that expose
        // <dialog> but do not implement showModal().
        dialog.setAttribute("open", "");
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => onOpenChange(false);
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    let disposed = false;
    setError(null);

    void (async () => {
      try {
        const response = await fetch(
          `/api/shop/product?slug=${encodeURIComponent(slug)}`,
          { signal: controller.signal },
        );
        const data = (await response.json()) as {
          product?: Product;
          error?: string;
        };
        if (disposed || controller.signal.aborted) return;
        if (!response.ok) {
          if (!fallbackProduct) {
            setError(data.error ?? "Unable to load this product.");
          }
          return;
        }
        if (data.product) setLoadedProduct({ slug, product: data.product });
      } catch {
        if (!disposed && !controller.signal.aborted && !fallbackProduct) {
          setError("We could not load this product right now.");
        }
      }
    })();

    return () => {
      disposed = true;
      controller.abort();
    };
  }, [fallbackProduct, slug, open]);

  const product = loadedProduct?.slug === slug ? loadedProduct.product : fallbackProduct ?? null;

  const productDetails = useMemo(
    () => (product ? formatProductDetails(product) : []),
    [product],
  );

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        const bounds = dialog.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        ) {
          dialog.close();
        }
      }}
      className="m-0 max-h-[calc(100dvh - 1rem)] w-full max-w-none overflow-hidden border-0 bg-transparent p-2 text-primary outline-none backdrop:bg-inverse-surface/60 backdrop:backdrop-blur-sm sm:left-1/2 sm:top-1/2 sm:max-h-[calc(100dvh - 3rem)] sm:w-[min(92vw,72rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:p-0"
    >
      <div className="mx-auto flex max-h-[calc(100dvh - 1rem)] flex-col overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-2xl sm:max-h-[calc(100dvh - 3rem)]">
        <header className="flex items-start justify-between gap-4 border-b border-outline-variant/15 px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0">
            <h1
              id={titleId}
              className="truncate font-headline text-xl font-bold tracking-tight sm:text-2xl"
            >
              {product?.name ?? "Loading product"}
            </h1>
            <p
              id={descriptionId}
              className="mt-1 text-sm text-on-surface-variant"
            >
              Review the essentials before opening the full product page.
            </p>
          </div>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close quick view"
              className="grid min-h-11 min-w-11 place-items-center rounded-full border border-outline-variant/25 text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </form>
        </header>

        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {error ? (
            <div className="m-5 rounded-xl border border-error/25 bg-error/5 p-4 text-sm text-error sm:m-7">
              {error}
            </div>
          ) : product ? (
            <div className="grid gap-0 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <div className="border-b border-outline-variant/15 bg-surface-container-low p-4 sm:p-6 lg:border-b-0 lg:border-r">
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-surface-container-high">
                  {product.images[0]?.imageUrl &&
                  !isKnownUnavailableExternalImage(
                    product.images[0].imageUrl,
                  ) ? (
                    <Image
                      src={product.images[0].imageUrl}
                      alt={product.images[0].altText || product.name}
                      fill
                      className="object-contain"
                      sizes="(max-width: 1024px) 100vw, 40vw"
                      priority
                      unoptimized={shouldUnoptimizeImage(
                        product.images[0].imageUrl,
                      )}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center p-6 text-center text-sm text-on-surface-variant">
                      Product image unavailable
                    </div>
                  )}
                </div>
                <div className="mt-4 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-on-surface-variant">
                      From
                    </p>
                    <p className="mt-1 font-headline text-2xl font-bold tracking-tight">
                      PHP {minVariantPrice(product).toLocaleString("en-PH")}
                    </p>
                  </div>
                  <p className="text-right text-xs text-on-surface-variant">
                    VAT incl.
                  </p>
                </div>
              </div>

              <div className="space-y-6 p-5 sm:p-7">
                <ProductVariantProvider product={product}>
                  <AddToCartSection
                    product={product}
                    testId="quick-view-add-to-bag"
                    compact
                    onAdded={(destination) => {
                      if (destination === "/cart") dialogRef.current?.close();
                    }}
                  />
                </ProductVariantProvider>

                <section
                  aria-labelledby={specsHeadingId}
                  className="border-t border-outline-variant/15 pt-5"
                >
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-on-surface-variant">
                        At a glance
                      </p>
                      <h2
                        id={specsHeadingId}
                        className="mt-1 font-headline text-lg font-bold tracking-tight"
                      >
                        Product details
                      </h2>
                    </div>
                    <span className="text-xs text-on-surface-variant">
                      {productDetails.length} details
                    </span>
                  </div>

                  {productDetails.length ? (
                    <div
                      className="mt-4 overflow-x-auto rounded-xl border border-outline-variant/15"
                      tabIndex={0}
                      role="region"
                      aria-labelledby={specsHeadingId}
                    >
                      <table className="w-full min-w-[24rem] text-left text-sm">
                        <caption className="sr-only">
                          Product details for {product.name}
                        </caption>
                        <tbody>
                          {productDetails.map(([label, value]) => (
                            <tr
                              key={`${label}-${value}`}
                              className="border-b border-outline-variant/10 last:border-b-0"
                            >
                              <th
                                scope="row"
                                className="w-2/5 px-3 py-2.5 text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                              >
                                {label}
                              </th>
                              <td className="px-3 py-2.5 text-primary">
                                {value}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl border border-outline-variant/15 p-4 text-sm text-on-surface-variant">
                      Product details will appear here once the
                      instrument details are confirmed.
                    </p>
                  )}

                  <a
                    href={`/shop/${product.slug}`}
                    className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary underline decoration-outline-variant underline-offset-4 transition-colors hover:decoration-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                  >
                    Open full product page
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </a>
                </section>
              </div>
            </div>
          ) : (
            <div className="p-7 text-sm text-on-surface-variant">
              Loading product details…
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
