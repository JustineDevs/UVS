import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image";
import type { Metadata } from "next";
import type { ShopQuery } from "@/lib/shop-url";
import { loadCmsCategoryContentPublic } from "@universal-music-store/platform-data";
import { SHOP_PRODUCT_PAGE_SIZE } from "@universal-music-store/validation";
import { CmsBlocksRenderer } from "@/components/CmsBlocksRenderer";
import {
  fetchProductsPage,
  fetchCategorySummaries,
  fetchVariantFacets,
} from "@/lib/catalog-fetch";
import {
  primaryCommerceFailure,
  secondaryCommerceFailure,
} from "@/lib/catalog-fetch-helpers";
import { shopHref } from "@/lib/shop-url";
import {
  parseShopPageQuery,
  parseShopPageQueryDiagnostics,
  normalizeShopPageSearchParams,
  canonicalShopSearchParams,
  shopPageShouldNoIndex,
} from "@/lib/shop-page-query";
import { ShopSortSelect } from "@/components/ShopSortSelect";
import { ShopFilters } from "./ShopFilters";
import { CatalogSearchTypeahead } from "@/components/CatalogSearchTypeahead";
import { StorefrontCommerceAlert } from "@/components/StorefrontCommerceAlert";
import {
  buildPageMetadata,
  SEO_KEYWORDS,
  SITE_DESCRIPTION,
} from "@/lib/seo";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";
import { ShopProductResults } from "./ShopProductResults";

// Read the POS-backed catalog fresh so newly added product images appear as
// soon as the Worker projection has been updated.
export const revalidate = 0;

type ShopSearchParams = Record<string, string | string[] | undefined>;
const DEFAULT_SHOP_CATEGORY = "guitars";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}): Promise<Metadata> {
  const sp = normalizeShopPageSearchParams(await searchParams);
  const q = parseShopPageQuery(sp);
  const category = q.category?.trim() || DEFAULT_SHOP_CATEGORY;
  const type = q.type?.trim() || undefined;
  const finish = q.finish?.trim() || undefined;
  const brand = q.brand?.trim() || undefined;
  const tag = q.tag?.trim() || undefined;
  const searchQ = q.q?.trim() || undefined;
  const pageTitle = searchQ
    ? `Search results for ${searchQ}`
    : "Shop music instruments and gear";
  const pageDescription = searchQ
    ? `Search the catalog for ${searchQ}. ${SITE_DESCRIPTION}`
    : category
      ? `Browse ${category.toLowerCase()} products in the live catalog. ${SITE_DESCRIPTION}`
      : SITE_DESCRIPTION;
  return buildPageMetadata({
    title: pageTitle,
    description: pageDescription,
    path: "/shop",
    keywords: [
      ...SEO_KEYWORDS.shop,
      ...(category ? [category] : []),
      ...(type ? [type] : []),
      ...(finish ? [finish] : []),
      ...(brand ? [brand] : []),
      ...(tag ? [tag] : []),
      ...(searchQ ? [searchQ] : []),
    ],
    noindex: shopPageShouldNoIndex(q),
  });
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  const sp = normalizeShopPageSearchParams(await searchParams);
  const cmsLocale = (sp.locale ?? "en").trim() || "en";
  const diagnostics = parseShopPageQueryDiagnostics(sp);
  const q = diagnostics.query;
  if (diagnostics.invalidKeys.length > 0) {
    const canonical = canonicalShopSearchParams(sp, q, diagnostics.invalidKeys);
    redirect(canonical ? `/shop?${canonical}` : "/shop");
  }
  const category = q.category?.trim() || DEFAULT_SHOP_CATEGORY;
  const type = q.type?.trim() || undefined;
  const finish = q.finish?.trim() || undefined;
  const brand = q.brand?.trim() || undefined;
  const tag = q.tag?.trim() || undefined;
  const pickupConfig = q.pickupConfig?.trim() || undefined;
  const bodyWood = q.bodyWood?.trim() || undefined;
  const condition = q.condition?.trim() || undefined;
  const minPrice = q.minPrice;
  const maxPrice = q.maxPrice;
  const searchQ = q.q?.trim() || undefined;
  const sort = q.sort ?? "newest";
  const offset = q.offset ?? 0;
  const limit = q.limit ?? SHOP_PRODUCT_PAGE_SIZE;

  const pageRes = await fetchProductsPage(limit, {
    category,
    type,
    finish,
    brand,
    tag,
    pickupConfig,
    bodyWood,
    condition,
    minPrice,
    maxPrice,
    q: searchQ,
    sort,
    offset,
    includeMetadata: true,
    revalidate: 0,
  });

  const blockingFailure = primaryCommerceFailure(pageRes);
  if (blockingFailure) {
    return (
      <main className="storefront-page-shell max-w-[1600px] pb-12 sm:pb-16 md:pb-24">
        <div className="mx-auto max-w-2xl pt-8">
          <StorefrontCommerceAlert failure={blockingFailure} />
        </div>
      </main>
    );
  }

  const okPage = pageRes as Extract<typeof pageRes, { kind: "ok" }>;
  const { products, total } = okPage;
  let fallbackCategories: Awaited<ReturnType<typeof fetchCategorySummaries>> | undefined;
  let fallbackFacets: Awaited<ReturnType<typeof fetchVariantFacets>> | undefined;
  if (!okPage.catalogMetadata) {
    [fallbackCategories, fallbackFacets] = await Promise.all([
      fetchCategorySummaries(),
      fetchVariantFacets(category),
    ]);
  }
  const categories = okPage.catalogMetadata?.categories ??
    (fallbackCategories?.kind === "ok" ? fallbackCategories.summaries : []);
  const cmsCategory = category
    ? await loadCmsCategoryContentPublic(
        category,
        cmsLocale,
        categories.find((item) => item.handle === category)?.id,
      )
    : null;
  const facets =
    okPage.catalogMetadata?.facets ??
    (fallbackFacets?.kind === "ok"
      ? fallbackFacets.facets
      : {
          types: [] as string[],
          finishes: [] as string[],
          brands: [] as string[],
          tags: [] as string[],
          pickupConfigs: [] as string[],
          bodyWoods: [] as string[],
          conditions: [] as string[],
        });

  const sidebarWarning = fallbackCategories && fallbackFacets
    ? secondaryCommerceFailure(fallbackCategories, fallbackFacets)
    : null;

  const base = (): ShopQuery => ({
    category,
    type,
    finish,
    brand,
    tag,
    pickupConfig,
    bodyWood,
    condition,
    minPrice,
    maxPrice,
    sort,
    search: searchQ,
  });

  const h = (patch: Partial<ShopQuery>) => shopHref({ ...base(), ...patch });
  const activeFilterCount = [
    type,
    finish,
    brand,
    tag,
    pickupConfig,
    bodyWood,
    condition,
    searchQ,
    minPrice,
    maxPrice,
  ].filter((value) => value !== undefined && value !== "").length;

  return (
    <CmsEditableStorefrontPage slug="shop" mode="prepend">
      <main className="storefront-page-shell max-w-[1600px] pb-12 sm:pb-16 md:pb-24">
      {sidebarWarning ? (
        <div className="mx-auto mb-8 max-w-3xl px-4 sm:px-6 lg:px-8">
          <StorefrontCommerceAlert failure={sidebarWarning} />
        </div>
      ) : null}
      {cmsCategory?.banner_url ? (
        <div className="relative mb-10 aspect-[21/9] w-full overflow-hidden rounded-2xl bg-surface-container-low">
          <Image
            src={cmsCategory.banner_url}
            alt={
              cmsCategory.banner_alt ??
              `${category ?? "Shop"} collection banner`
            }
            fill
            sizes="(max-width: 1600px) 100vw, 1600px"
            className="object-cover"
            priority
            unoptimized={shouldUnoptimizeImage(cmsCategory.banner_url)}
          />
        </div>
      ) : null}
      {searchQ ? (
        <header className="mb-8 border-b border-outline-variant/15 pb-6 sm:mb-10">
          <div className="min-w-0">
            <h1 className="font-headline text-4xl font-bold leading-tight tracking-tight text-primary sm:text-5xl">
              Search results
            </h1>
            <p className="mt-4 font-body text-base text-on-surface-variant">
              Search results for{" "}
              <strong className="text-primary">{searchQ}</strong>
            </p>
          </div>
        </header>
      ) : null}

      {categories.length > 0 ? (
        <nav aria-label="Shop categories" className="mb-8 overflow-x-auto pb-1">
          <ul className="flex min-w-max gap-2">
            {categories.map((item) => (
              <li key={item.id}>
                <Link
                  href={
                    item.handle === DEFAULT_SHOP_CATEGORY
                      ? "/shop"
                      : shopHref({ category: item.handle })
                  }
                  aria-current={category === item.handle ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    category === item.handle
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline-variant/30 bg-surface-container-lowest text-on-surface-variant hover:border-primary/50 hover:text-primary"
                  }`}
                >
                  <span>{item.category}</span>
                  <span className="text-xs tabular-nums opacity-70">
                    {item.count}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {cmsCategory?.blocks?.length ? (
        <div className="mb-10">
          {await CmsBlocksRenderer({ blocks: cmsCategory.blocks })}
        </div>
      ) : null}

      <div className="mb-8 border-y border-outline-variant/20 py-4 sm:py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-6">
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-sm font-semibold text-primary">
              Search products
            </p>
            <CatalogSearchTypeahead
              initialQ={searchQ}
              category={category}
              type={type}
              finish={finish}
              brand={brand}
              pickupConfig={pickupConfig}
              bodyWood={bodyWood}
              condition={condition}
              minPrice={minPrice}
              maxPrice={maxPrice}
              sort={sort}
            />
          </div>
          <div className="flex flex-wrap items-end gap-4 lg:shrink-0">
            <ShopSortSelect
              value={sort}
              category={category}
              type={type}
              finish={finish}
              brand={brand}
              pickupConfig={pickupConfig}
              bodyWood={bodyWood}
              condition={condition}
              minPrice={minPrice}
              maxPrice={maxPrice}
              search={searchQ}
            />
            {activeFilterCount > 0 ? (
              <Link
                href="/shop"
                className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 hover:text-on-surface"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-8 lg:flex-row lg:gap-10">
        <ShopFilters
          activeFilterCount={activeFilterCount}
          facets={facets}
          category={category}
          type={type}
          finish={finish}
          brand={brand}
          tag={tag}
          pickupConfig={pickupConfig}
          bodyWood={bodyWood}
          condition={condition}
          sort={sort}
          search={searchQ}
          minPrice={minPrice}
          maxPrice={maxPrice}
          href={h}
        />

        <ShopProductResults
          products={products}
          total={total}
          offset={offset}
          limit={limit}
          searchQ={searchQ}
          href={h}
        />
      </div>
      </main>
    </CmsEditableStorefrontPage>
  );
}
