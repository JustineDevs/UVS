"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import Link from "next/link";
import type { Product } from "@universal-music-store/types";
import { ProductQuickViewModal } from "@/components/ProductQuickViewModal";
import { trackProductClick } from "@/lib/analytics";

export function QuickViewButton({
  slug,
  product,
  productId,
}: {
  slug: string;
  product?: Product;
  productId?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="flex min-h-11 overflow-hidden rounded-lg border border-outline-variant/25 bg-surface-container-lowest text-primary shadow-sm">
        <button
          type="button"
          title="Quick view"
          aria-label="Quick view"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }}
          className="inline-flex w-11 shrink-0 items-center justify-center border-r border-outline-variant/25 transition-colors hover:bg-surface-container-low focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
        >
          <Eye className="size-4" aria-hidden="true" />
        </button>
        <Link
          href={`/shop/${slug}`}
          className="inline-flex min-w-0 flex-1 items-center justify-center px-3 text-center text-[10px] font-bold uppercase tracking-[0.16em] transition-colors hover:bg-primary hover:text-on-primary focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
          onClick={() =>
            trackProductClick({ slug, id: productId ?? product?.id ?? slug })
          }
        >
          View product
        </Link>
      </div>
      <ProductQuickViewModal
        slug={slug}
        fallbackProduct={product}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
