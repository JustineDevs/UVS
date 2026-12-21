import Link from "next/link";
import type { Product } from "@universal-music-store/types";
import type { ShopQuery } from "@/lib/shop-url";
import { CatalogProductCard } from "@/components/CatalogProductCard";

type ShopProductResultsProps = {
  products: Product[];
  total: number;
  offset: number;
  limit: number;
  searchQ?: string;
  href: (_patch: Partial<ShopQuery>) => string;
};

export function ShopProductResults({
  products,
  total,
  offset,
  limit,
  searchQ,
  href,
}: ShopProductResultsProps): React.ReactElement {
  const hasMore = offset + products.length < total;

  return (
    <div className="flex-grow">
      {products.length === 0 ? (
        <div className="rounded-lg border border-surface-container-high bg-surface-container-lowest p-12 text-center">
          <p
            className="text-on-surface-variant"
            role="status"
            aria-live="polite"
          >
            {searchQ
              ? `No products found for “${searchQ}”. Try a broader term or browse the full catalog.`
              : "No products match these filters."}
          </p>
          <Link
            href={searchQ ? href({ search: undefined, offset: 0 }) : "/shop"}
            className="mt-4 inline-flex min-h-11 items-center text-primary text-sm font-medium underline"
          >
            {searchQ ? "Clear search" : "View all products"}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <div key={product.id}>
              <CatalogProductCard product={product} intervalMs={3000} />
            </div>
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="mt-16 flex flex-col items-center gap-6">
          <p
            className="font-body text-xs text-on-surface-variant uppercase tracking-widest"
            role="status"
            aria-live="polite"
          >
            Showing {offset + 1}–{Math.min(offset + products.length, total)} of {total}
          </p>
          <nav
            aria-label="Shop pages"
            className="flex flex-wrap items-center justify-center gap-3"
          >
            {offset > 0 ? (
              <Link
                href={href({ offset: Math.max(0, offset - limit) })}
                rel="prev"
                aria-label="Previous shop page"
                className="inline-flex min-h-11 items-center border border-outline-variant/50 px-6 py-3 text-xs font-bold uppercase tracking-[0.2em] text-primary transition-colors hover:border-primary"
              >
                Previous page
              </Link>
            ) : null}
            {hasMore ? (
              <Link
                href={href({ offset: offset + limit })}
                rel="next"
                aria-label="Next shop page"
                className="inline-flex min-h-11 items-center border border-primary px-6 py-3 text-xs font-bold uppercase tracking-[0.2em] text-primary transition-colors hover:bg-primary hover:text-on-primary"
              >
                Next page
              </Link>
            ) : null}
          </nav>
        </div>
      )}
    </div>
  );
}
