"use client";

import { useEffect, useRef, useState } from "react";
import {
  readCart,
  subscribeToCartUpdates,
  writeCart,
  type CartLine,
} from "@/lib/cart";
import { cartCatalogSyncKey } from "./checkout-state";

type CatalogProduct = {
  name?: unknown;
  thumbnail?: unknown;
  images?: unknown[];
  variants?: unknown[];
};

type UseCheckoutCartLinesResult = {
  lines: CartLine[];
};

async function refreshCatalogLine(
  line: CartLine,
  signal: AbortSignal,
): Promise<CartLine> {
  if (!line.slug) return line;

  try {
    const response = await fetch(
      `/api/shop/product?slug=${encodeURIComponent(line.slug)}`,
      { cache: "no-store", signal },
    );
    if (!response.ok) return line;

    const body = (await response.json()) as { product?: CatalogProduct };
    const product = body.product;
    if (!product) return line;

    const variant = Array.isArray(product.variants)
      ? (product.variants.find(
          (item) =>
            item &&
            typeof item === "object" &&
            (item as { id?: unknown }).id === line.variantId,
        ) as { price?: unknown; currencyCode?: unknown } | undefined)
      : undefined;
    const firstImage = Array.isArray(product.images)
      ? (product.images.find(
          (item) =>
            item &&
            typeof item === "object" &&
            typeof (item as { imageUrl?: unknown }).imageUrl === "string",
        ) as { imageUrl: string } | undefined)
      : undefined;

    return {
      ...line,
      ...(typeof product.name === "string" ? { name: product.name } : {}),
      thumbnail:
        firstImage?.imageUrl ??
        (typeof product.thumbnail === "string" ? product.thumbnail : undefined),
      ...(typeof variant?.price === "number" ? { price: variant.price } : {}),
      ...(typeof variant?.currencyCode === "string"
        ? { currencyCode: variant.currencyCode }
        : {}),
    };
  } catch {
    return line;
  }
}

/** Keeps checkout lines current across tabs and catalog changes without coupling the page to fetch lifecycles. */
export function useCheckoutCartLines(): UseCheckoutCartLinesResult {
  const [lines, setLines] = useState<CartLine[]>([]);
  const catalogSyncKeyRef = useRef("");

  useEffect(() => {
    const refresh = () => setLines(readCart());
    refresh();
    return subscribeToCartUpdates(refresh);
  }, []);

  useEffect(() => {
    const syncKey = cartCatalogSyncKey(lines);
    if (!lines.length || catalogSyncKeyRef.current === syncKey) return;
    catalogSyncKeyRef.current = syncKey;
    let active = true;
    const controller = new AbortController();

    void Promise.all(
      lines.map((line) => refreshCatalogLine(line, controller.signal)),
    ).then((syncedLines) => {
      if (!active) return;
      const latestLines = readCart();
      const latestByVariant = new Map(
        latestLines.map((line) => [line.variantId, line]),
      );
      const nextLines = syncedLines.map((line) => ({
        ...line,
        quantity:
          latestByVariant.get(line.variantId)?.quantity ?? line.quantity,
      }));
      if (JSON.stringify(nextLines) !== JSON.stringify(latestLines)) {
        writeCart(nextLines, { sameTab: true });
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [lines]);

  return { lines };
}
