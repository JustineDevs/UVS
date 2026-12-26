import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ShoppingBag } from "lucide-react";
import { CartPageClient } from "./cart-client";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { CheckoutTrustBadges } from "@/components/CheckoutTrustBadges";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Cart",
  description: "Review items before checkout.",
  path: "/cart",
  keywords: [...SEO_KEYWORDS.utility],
  noindex: true,
});

export default async function CartPage() {
  return (
    <CmsEditableStorefrontPage slug="cart" mode="prepend">
      <main className="storefront-page-shell motion-surface max-w-6xl">
      <section className="overflow-hidden rounded-[2rem] border border-outline-variant/20 bg-surface-container-lowest shadow-sm">
        <header className="border-b border-outline-variant/20 px-6 py-7 sm:px-8 sm:py-9">
          <div className="flex flex-col justify-between gap-7 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-on-surface-variant">
                <ShoppingBag
                  aria-hidden="true"
                  className="size-4 text-primary"
                />
                <span>Your bag</span>
              </div>
              <h1 className="mt-3 text-balance font-headline text-4xl font-bold tracking-tight text-primary sm:text-5xl">
                Cart
              </h1>
              <p className="mt-2 max-w-md text-sm leading-6 text-on-surface-variant">
                Review your picks, adjust quantities, and continue when you’re
                ready.
              </p>
            </div>
            <Link
              href="/shop"
              className="group relative inline-grid size-11 shrink-0 place-items-center self-start rounded-full border border-outline-variant/30 bg-surface text-primary transition-colors hover:border-primary/50 hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:self-auto"
              aria-label="Continue shopping"
              title="Continue shopping"
            >
              <ArrowUpRight
                aria-hidden="true"
                className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-[calc(100%+0.5rem)] z-10 whitespace-nowrap rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-on-primary opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                Continue shopping
              </span>
            </Link>
          </div>
        </header>
        <CartPageClient />
      </section>
      <CheckoutTrustBadges />
      </main>
    </CmsEditableStorefrontPage>
  );
}
