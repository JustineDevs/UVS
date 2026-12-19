"use client";

import type { Product, ProductVariant } from "@universal-music-store/types";
import { createContext, useContext, useMemo, useState } from "react";
import { isVariantSellable } from "./product-variant-rules";
export { findSellableVariantForOptions, isVariantSellable } from "./product-variant-rules";

type ProductVariantContextValue = {
  variant: ProductVariant | undefined;
  selectVariant: (_variantId: string) => void;
  isVariantAvailable: (_variantId: string) => boolean;
};

const ProductVariantContext = createContext<ProductVariantContextValue | null>(null);


export function ProductVariantProvider({
  product,
  children,
}: {
  product: Product;
  children: React.ReactNode;
}) {
  const initialVariant = useMemo(
    () => product.variants.find(isVariantSellable) ?? product.variants[0],
    [product.variants],
  );
  const [variantId, setVariantId] = useState(initialVariant?.id ?? "");
  const variant = product.variants.find((item) => item.id === variantId);
  const value = useMemo(
    () => ({
      variant,
      isVariantAvailable: (id: string) => {
        const candidate = product.variants.find((item) => item.id === id);
        return Boolean(candidate && isVariantSellable(candidate));
      },
      selectVariant: (nextVariantId: string) => {
        if (product.variants.some((item) => item.id === nextVariantId)) {
          setVariantId(nextVariantId);
        }
      },
    }),
    [product.variants, variant],
  );

  return <ProductVariantContext.Provider value={value}>{children}</ProductVariantContext.Provider>;
}

export function useProductVariant(): ProductVariantContextValue {
  const value = useContext(ProductVariantContext);
  if (!value) throw new Error("useProductVariant must be used inside ProductVariantProvider");
  return value;
}
