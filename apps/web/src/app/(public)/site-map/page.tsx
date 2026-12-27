import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { fetchProductSlugsForSitemap } from "@/lib/catalog-fetch";
import {
  StorefrontCard,
  StorefrontPageFrame,
  StorefrontPageHeader,
} from "@/components/storefront/StorefrontPagePrimitives";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Site map",
  description: "Structured list of main storefront pages.",
  path: "/site-map",
  keywords: [...SEO_KEYWORDS.sitewide],
  noindex: true,
});

// Catalog-backed links must refresh after POS/CMS changes instead of being
// frozen at the build-time catalog snapshot. This page is noindex and serves
// as an operator-facing diagnostic, so a live read is the honest contract.
export const dynamic = "force-dynamic";

const links: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/search", label: "Search" },
  { href: "/checkout", label: "Checkout / bag" },
  { href: "/account/profile", label: "My account" },
  { href: "/login", label: "Login" },
  { href: "/help", label: "Help center" },
  { href: "/shipping", label: "Shipping" },
  { href: "/returns", label: "Returns & exchanges" },
  { href: "/warranty", label: "Warranty" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/cookies", label: "Cookies" },
  { href: "/accessibility", label: "Accessibility" },
  { href: "/preferences", label: "Local preferences" },
  { href: "/blog", label: "Blog" },
];

export default async function SitemapPage() {
  const productSlugs = await fetchProductSlugsForSitemap(1000);
  const productLinks = productSlugs.map((slug) => ({
    href: `/shop/${encodeURIComponent(slug)}`,
    label: slug,
  }));
  return (
    <CmsEditableStorefrontPage slug="site-map">
      <StorefrontPageFrame width="standard">
      <StorefrontPageHeader
        title="Site map"
        description="Browse the storefront by purpose, then open the product catalog when you know what you want."
      />
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <StorefrontCard as="div" className="p-5 sm:p-6">
          <h2 className="font-headline text-lg font-bold text-primary">
            Storefront pages
          </h2>
          <ul className="mt-4 space-y-3">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-sm font-medium text-primary underline underline-offset-4"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </StorefrontCard>
        <StorefrontCard as="div" className="p-5 sm:p-6">
          <h2 className="font-headline text-lg font-bold text-primary">
            Products
          </h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            Browse the current catalog by product page.
          </p>
          <ul className="mt-4 space-y-3">
            {productLinks.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-sm font-medium text-primary underline underline-offset-4"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </StorefrontCard>
      </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
