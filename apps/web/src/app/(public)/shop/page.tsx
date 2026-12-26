import { redirect } from "next/navigation";
import type { Metadata } from "next";
import type { ShopQuery } from "@/lib/shop-url";
import { loadCmsCategoryContentPublic } from "@universal-music-store/platform-data";
import { SHOP_PRODUCT_PAGE_SIZE } from "@universal-music-store/validation";
import { StorefrontCommerceAlert } from "@/components/StorefrontCommerceAlert";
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
import {
  buildPageMetadata,
  SEO_KEYWORDS,
  SITE_DESCRIPTION,
} from "@/lib/seo";
import { ShopPageContent } from "./ShopPageContent";

// Read the published Worker projection. Pancake freshness is maintained by
// reconciliation/webhooks; customer-facing page loads must not call Pancake.
export const revalidate = 0;

type ShopSearchParams = Record<string, string | string[] | undefined>;
// Start with the complete sellable catalog. Category navigation remains
// explicit, so an isolated preview catalog cannot appear empty merely because
// its smoke fixtures do not carry production taxonomy.
const DEFAULT_SHOP_CATEGORY = "";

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

  const [pageRes, cmsCategory] = await Promise.all([
    fetchProductsPage(limit, {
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
      revalidate: 30,
    }),
    category
      ? loadCmsCategoryContentPublic(category, cmsLocale)
      : Promise.resolve(null),
  ]);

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
    <ShopPageContent
      category={category}
      searchQ={searchQ}
      type={type}
      finish={finish}
      brand={brand}
      tag={tag}
      pickupConfig={pickupConfig}
      bodyWood={bodyWood}
      condition={condition}
      minPrice={minPrice}
      maxPrice={maxPrice}
      sort={sort}
      offset={offset}
      limit={limit}
      products={products}
      total={total}
      categories={categories}
      facets={facets}
      cmsCategory={cmsCategory}
      sidebarWarning={sidebarWarning}
      activeFilterCount={activeFilterCount}
      href={h}
    />
  );
}
