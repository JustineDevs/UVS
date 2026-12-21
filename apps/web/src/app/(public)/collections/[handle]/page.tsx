import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { loadCmsCategoryContentPublic } from "@universal-music-store/platform-data";
import { sanitizeCmsHtml } from "@universal-music-store/validation";
import { CatalogProductCard } from "@/components/CatalogProductCard";
import { StorefrontCommerceAlert } from "@/components/StorefrontCommerceAlert";
import { fetchCategorySummaries, fetchProductsPage } from "@/lib/catalog-fetch";
import { buildPageMetadata, canonicalUrl, serializeJsonLd, SITE_DESCRIPTION } from "@/lib/seo";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";
import { decodeCollectionHandle } from "@/lib/collection-route";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

const getCategorySummaries = cache(fetchCategorySummaries);

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ locale?: string; page?: string; sort?: string }>;
};

const collectionSorts = [
  { value: "newest", label: "Newest" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const canonicalHandle = decodeCollectionHandle(handle) ?? "collections";
  const categories = await getCategorySummaries();
  const label = categories.kind === "ok"
    ? categories.summaries.find((category) => category.handle.toLowerCase() === canonicalHandle.toLowerCase())?.category ?? canonicalHandle
    : canonicalHandle;
  return buildPageMetadata({
    title: `${label} collection`,
    description: `Browse the ${label} collection. ${SITE_DESCRIPTION}`,
    path: `/collections/${encodeURIComponent(canonicalHandle)}`,
  });
}

export default async function CollectionByHandlePage({ params, searchParams }: Props) {
  const { handle } = await params;
  const h = decodeCollectionHandle(handle);
  if (!h) notFound();
  const { locale = "en", page: pageRaw, sort: sortRaw } = await searchParams;
  const parsedPage = Number.parseInt(pageRaw ?? "1", 10);
  const currentPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const sort = collectionSorts.some((option) => option.value === sortRaw)
    ? sortRaw as (typeof collectionSorts)[number]["value"]
    : "newest";
  const sortLabel = collectionSorts.find((option) => option.value === sort)?.label ?? "Newest";
  const pageSize = 24;

  const [categories, page] = await Promise.all([
    getCategorySummaries(),
    fetchProductsPage(pageSize, {
      category: h,
      sort,
      offset: (currentPage - 1) * pageSize,
      revalidate: 30,
    }),
  ]);
  const category = categories.kind === "ok"
    ? categories.summaries.find((c) => c.handle.toLowerCase() === h.toLowerCase())
    : null;
  if (categories.kind === "ok" && !category) notFound();
  const categoryLabel = category?.category ?? h;
  if (page.kind !== "ok") return <main className="storefront-page-shell"><StorefrontCommerceAlert failure={page} /></main>;
  const cms = await loadCmsCategoryContentPublic(h, locale.trim() || "en", category?.id);

  const collectionUrl = canonicalUrl(`/collections/${encodeURIComponent(h)}`);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Collections", item: canonicalUrl("/collections") },
          { "@type": "ListItem", position: 2, name: categoryLabel, item: collectionUrl },
        ],
      },
      {
        "@type": "ItemList",
        name: `${categoryLabel} products`,
        numberOfItems: page.total,
        itemListElement: page.products.map((product, index) => ({
          "@type": "ListItem",
          position: (currentPage - 1) * pageSize + index + 1,
          url: canonicalUrl(`/shop/${encodeURIComponent(product.slug)}`),
          name: product.name,
        })),
      },
    ],
  };

  return (
    <CmsEditableStorefrontPage slug="collection" mode="prepend">
      <main className="storefront-page-shell max-w-[1600px] pb-16">
      <script type="application/ld+json" /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */ dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }} />
      {cms?.banner_url ? <div className="relative mb-10 aspect-[21/9] overflow-hidden rounded-2xl bg-surface-container-low"><Image src={cms.banner_url} alt={cms.banner_alt ?? `${categoryLabel} collection banner`} fill priority className="object-cover" sizes="100vw" unoptimized={shouldUnoptimizeImage(cms.banner_url)} /></div> : null}
      <header className="mb-10 max-w-3xl">
        <nav aria-label="Breadcrumb" className="mb-5 text-sm text-on-surface-variant">
          <Link href="/collections" className="underline underline-offset-4">All collections</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page">{categoryLabel}</span>
        </nav>
        <h1 className="font-headline text-4xl font-bold tracking-tighter text-primary sm:text-6xl">{categoryLabel}</h1>
        {cms?.intro_html?.trim() ? <div className="mt-4 leading-relaxed text-on-surface-variant" /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- CMS HTML is sanitized before rendering. */ dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(String(cms.intro_html)) }} /> : <p className="mt-4 text-on-surface-variant">Browse instruments and gear in the {categoryLabel} collection.</p>}
        <p className="mt-4 text-sm text-on-surface-variant" aria-live="polite">
          {page.total === 0 ? "No products currently available" : `Showing ${page.total} ${page.total === 1 ? "product" : "products"}`}
        </p>
        <nav aria-label="Collection sort" className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-on-surface-variant">Sort:</span>
          <span className="text-on-surface-variant" aria-live="polite">Sorted by {sortLabel.toLowerCase()}</span>
          {collectionSorts.map((option) => (
            <Link
              key={option.value}
              href={`/collections/${encodeURIComponent(h)}?sort=${option.value}`}
              aria-current={sort === option.value ? "page" : undefined}
              className={`min-h-11 rounded border px-3 py-2 font-semibold ${sort === option.value ? "border-primary bg-primary text-on-primary" : "border-outline-variant/40 hover:border-primary"}`}
            >
              {option.label}
            </Link>
          ))}
        </nav>
      </header>
      {page.products.length ? <ul aria-label={`${categoryLabel} products`} className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">{page.products.map((product) => <li key={product.id}><CatalogProductCard product={product} /></li>)}</ul> : <p className="text-on-surface-variant">{currentPage > 1 ? "That collection page is no longer available." : "No products are currently available in this collection."}</p>}
      {page.total > pageSize ? (
        <nav aria-label="Collection pages" className="mt-12 flex items-center justify-between gap-4 border-t border-outline-variant/20 pt-6">
          {currentPage > 1 ? <Link href={`/collections/${encodeURIComponent(h)}?sort=${sort}&page=${currentPage - 1}`} className="min-h-11 rounded border border-outline-variant/40 px-4 py-2 text-sm font-semibold hover:border-primary">Previous</Link> : <span />}
          <span className="text-sm text-on-surface-variant">Page {currentPage} of {Math.ceil(page.total / pageSize)}</span>
          {currentPage < Math.ceil(page.total / pageSize) ? <Link href={`/collections/${encodeURIComponent(h)}?sort=${sort}&page=${currentPage + 1}`} className="min-h-11 rounded border border-outline-variant/40 px-4 py-2 text-sm font-semibold hover:border-primary">Next</Link> : <span />}
        </nav>
      ) : null}
      </main>
    </CmsEditableStorefrontPage>
  );
}
