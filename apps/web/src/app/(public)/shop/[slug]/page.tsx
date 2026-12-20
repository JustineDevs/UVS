import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { Metadata } from "next";
import { AddToCartSection } from "@/components/AddToCartSection";
import { PdpRelatedItems } from "@/components/PdpRelatedItems";
import { ProductSpecifications } from "@/components/ProductDetailsAccordions";
import { ProductGalleryCarousel } from "@/components/ProductGalleryCarousel";
import { ProductRatingNearTitle } from "@/components/ProductRatingNearTitle";
import { ProductQaSection } from "@/components/ProductQaSection";
import { ProductReviewsSection } from "@/components/ProductReviewsSection";
import { ProductViewTracker } from "@/components/ProductViewTracker";
import { StorefrontCommerceAlert } from "@/components/StorefrontCommerceAlert";
import { ShareProductButton } from "@/components/ShareProductButton";
import {
  fetchProductBySlug,
  fetchProductsPage,
  fetchRelatedProducts,
} from "@/lib/catalog-fetch";
import { fetchProductQaEntries } from "@/lib/product-qa";
import {
  fetchProductReviews,
  summarizeProductReviews,
} from "@/lib/product-reviews";
import {
  buildJsonLdProduct,
  buildJsonLdBreadcrumb,
  buildPageMetadata,
  canonicalUrl,
  serializeJsonLd,
  SEO_KEYWORDS,
  SITE_NAME,
} from "@/lib/seo";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";
import { ProductVariantProvider } from "@/components/ProductVariantProvider";
import { ProductSelectedPrice } from "@/components/ProductSelectedPrice";
import { ProductStarterKit } from "@/components/ProductStarterKit";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

const getProductBySlug = cache(fetchProductBySlug);

/** Product detail reads stay live so variant availability does not inherit catalog ISR. */
export const dynamic = "force-dynamic";

/**
 * Optional PDP enrichments must never hold the product route hostage when a
 * secondary service is slow or unavailable. The catalog product itself is
 * authoritative; reviews, Q&A, and related products can safely render empty
 * and recover on a later request.
 */
async function withPdpDeadline<T>(
  operation: Promise<T>,
  fallback: T,
  timeoutMs = 4_000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function generateStaticParams() {
  const { fetchProductSlugsForSitemap } = await import("@/lib/catalog-fetch");
  try {
    const slugs = await fetchProductSlugsForSitemap(500);
    return slugs.map((slug) => ({ slug }));
  } catch {
    return [];
  }
}

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const res = await getProductBySlug(slug);
  if (res.kind !== "ok") {
    return { title: "Product" };
  }
  const { product } = res;
  const minPrice = Math.min(...product.variants.map((v) => v.price));
  const image = product.images[0]?.imageUrl;
  const desc =
    product.seoDescription?.trim() ||
    product.description?.slice(0, 155) ||
    `${product.name}, PHP ${minPrice.toLocaleString("en-PH")}. ${product.category ?? "Music"}. ${SITE_NAME}.`;

  return buildPageMetadata({
    title: product.name,
    description: desc,
    path: `/shop/${slug}`,
    keywords: [
      ...SEO_KEYWORDS.product,
      ...(product.category ? [product.category] : []),
      ...(product.brand ? [product.brand] : []),
    ],
    openGraphType: "website",
    image: image,
    imageAlt: product.name,
  });
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const res = await getProductBySlug(slug);

  if (res.kind === "misconfigured" || res.kind === "service_error") {
    return (
      <main className="storefront-page-shell storefront-pdp-shell w-full">
        <div className="mx-auto max-w-2xl pt-8">
          <StorefrontCommerceAlert failure={res} />
        </div>
      </main>
    );
  }

  if (res.kind !== "ok") {
    notFound();
  }

  const { product } = res;

  const [relatedRes, categoryRes, brandRes, reviews, qaEntries] =
    await Promise.all([
      withPdpDeadline(fetchRelatedProducts(product, 4), {
        kind: "ok",
        products: [],
      }),
      withPdpDeadline(
        product.category?.trim()
          ? fetchProductsPage(6, { category: product.category, sort: "newest" })
          : Promise.resolve({ kind: "ok" as const, products: [], total: 0 }),
        { kind: "ok", products: [], total: 0 },
      ),
      withPdpDeadline(
        product.brand?.trim()
          ? fetchProductsPage(6, { brand: product.brand, sort: "newest" })
          : Promise.resolve({ kind: "ok" as const, products: [], total: 0 }),
        { kind: "ok", products: [], total: 0 },
      ),
      withPdpDeadline(
        fetchProductReviews(slug, { webcakeProductId: product.id }),
        [],
      ),
      withPdpDeadline(
        fetchProductQaEntries(slug, { webcakeProductId: product.id }),
        [],
      ),
    ]);
  const reviewSummary = summarizeProductReviews(reviews);
  const relatedProducts = relatedRes.kind === "ok" ? relatedRes.products : [];
  const withoutCurrent = (products: typeof relatedProducts) =>
    products.filter((item) => item.id !== product.id);
  const relatedByCategory = withoutCurrent(
    categoryRes.kind === "ok" && categoryRes.products.length
      ? categoryRes.products
      : relatedProducts,
  );
  const relatedByBrand = withoutCurrent(
    brandRes.kind === "ok" && brandRes.products.length
      ? brandRes.products
      : relatedProducts.filter((item) => item.brand === product.brand),
  );

  const minPrice = Math.min(...product.variants.map((v) => v.price));
  const productJsonLd = buildJsonLdProduct({
    ...product,
    reviewAverage: reviewSummary.average,
    reviewCount: reviewSummary.count,
  });
  const breadcrumbJsonLd = buildJsonLdBreadcrumb([
    { name: "Home", href: "/" },
    { name: "Shop", href: "/shop" },
    { name: product.name, href: `/shop/${slug}` },
  ]);

  return (
    <CmsEditableStorefrontPage slug="product" mode="prepend">
      <>
      {/* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */}
      <script
        type="application/ld+json"
        /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */
        dangerouslySetInnerHTML={{
          /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */
          __html: serializeJsonLd(productJsonLd),
        }}
      />
      {/* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */}
      <script
        type="application/ld+json"
        /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */
        dangerouslySetInnerHTML={{
          /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */
          __html: serializeJsonLd(breadcrumbJsonLd),
        }}
      />
      <main className="storefront-page-shell storefront-pdp-shell w-full">
        <nav
          aria-label="Breadcrumb"
          className="mx-auto mb-6 flex w-full max-w-7xl items-center gap-1 text-xs text-on-surface-variant"
        >
          <Link href="/" className="hover:text-primary">
            Home
          </Link>
          <span aria-hidden="true" className="select-none">
            /
          </span>
          <Link href="/shop" className="hover:text-primary">
            Shop
          </Link>
          <span aria-hidden="true" className="select-none">
            /
          </span>
          <span className="text-primary font-medium" aria-current="page">
            {product.name}
          </span>
        </nav>
        <ProductViewTracker slug={slug} id={product.id} />
        <ProductVariantProvider product={product}>
          <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-10 lg:gap-14 xl:grid-cols-[minmax(0,1.08fr)_minmax(24rem,0.92fr)] xl:gap-16 2xl:gap-20">
            <div className="min-w-0 xl:sticky xl:top-24">
              <ProductGalleryCarousel
                key={product.id}
                slides={product.gallerySlides}
                productName={product.name}
              />
            </div>

            <div className="min-w-0">
              <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-5 shadow-sm sm:p-7">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded bg-primary px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-on-primary">
                        {product.brand || "Universal Music Store"}
                      </span>
                      {(() => {
                        const compareAt = product.variants
                          .map((variant) => variant.compareAtPrice)
                          .filter(
                            (value): value is number =>
                              typeof value === "number" && value > minPrice,
                          )
                          .sort((a, b) => a - b)[0];
                        return compareAt ? (
                          <span className="rounded bg-secondary px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-on-secondary">
                            Save PHP{" "}
                            {(compareAt - minPrice).toLocaleString("en-PH")}
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <ShareProductButton
                        title={product.name}
                        description={product.description ?? undefined}
                        url={canonicalUrl(`/shop/${product.slug}`)}
                      />
                    </div>
                  </div>
                  <h1 className="font-headline text-3xl font-bold tracking-tight text-primary sm:text-4xl">
                    {product.name}
                  </h1>
                  {product.tags.length > 0 ? (
                    <ul className="flex flex-wrap gap-2" aria-label="Product tags">
                      {product.tags.map((tag) => (
                        <li key={tag} className="rounded-full bg-surface-container-low px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                          {tag}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <ProductRatingNearTitle
                    average={reviewSummary.average}
                    count={reviewSummary.count}
                  />
                  <ProductSelectedPrice fallback={minPrice} />
                  <ProductStarterKit product={product} compact />
                </div>

                <div className="mt-4 space-y-5">
                  <AddToCartSection product={product} />
                  <ProductSpecifications product={product} />
                </div>
              </div>
            </div>
          </div>
        </ProductVariantProvider>

        <ProductReviewsSection
          key={`${product.id}:${slug}`}
          productSlug={slug}
          webcakeProductId={product.id}
          reviews={reviews}
        />

        {product.lifestyleImageUrl?.trim() ? (
          <section
            className="mt-16 border-t border-outline-variant/20 pt-16"
            aria-labelledby="lifestyle-heading"
          >
            <h2
              id="lifestyle-heading"
              className="mb-6 font-headline text-lg font-bold uppercase tracking-wider text-primary"
            >
              Shop the look
            </h2>
            <div className="relative aspect-[4/3] w-full max-w-4xl overflow-hidden rounded-lg bg-surface-container-low">
              <Image
                src={product.lifestyleImageUrl!.trim()}
                alt={`${product.name} lifestyle`}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 896px"
                unoptimized={shouldUnoptimizeImage(product.lifestyleImageUrl)}
              />
              {product.hotspots.map((h) => (
                <Link
                  key={`${h.productSlug}-${h.xPct}-${h.yPct}`}
                  href={`/shop/${h.productSlug}`}
                  className="absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-on-primary bg-primary text-[10px] font-bold uppercase text-on-primary shadow-md hover:bg-on-primary hover:text-primary"
                  style={{ left: `${h.xPct}%`, top: `${h.yPct}%` }}
                  title={h.label ?? "View product"}
                >
                  +
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {relatedByCategory.length || relatedByBrand.length ? (
          <div className="mt-16">
            <PdpRelatedItems
              byCategory={relatedByCategory}
              byBrand={relatedByBrand}
            />
          </div>
        ) : null}

        <ProductQaSection entries={qaEntries} />
      </main>
      </>
    </CmsEditableStorefrontPage>
  );
}
