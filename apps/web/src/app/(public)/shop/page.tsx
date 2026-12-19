import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image";
import type { Metadata } from "next";
import type { ShopQuery } from "@/lib/shop-url";
import { loadCmsCategoryContentPublic } from "@universal-music-store/platform-data";
import { SHOP_PRODUCT_PAGE_SIZE } from "@universal-music-store/validation";
import { CatalogProductCard } from "@/components/CatalogProductCard";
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
import { cssColorForVariantColorLabel } from "@/lib/variant-color-swatch";
import { shopHref } from "@/lib/shop-url";
import {
  parseShopPageQuery,
  parseShopPageQueryDiagnostics,
  normalizeShopPageSearchParams,
  shopPageShouldNoIndex,
} from "@/lib/shop-page-query";
import { ShopPriceRangeForm } from "@/components/ShopPriceRangeForm";
import { ShopSortSelect } from "@/components/ShopSortSelect";
import { ShopFilterDrawer } from "@/components/ShopFilterDrawer";
import { ShopFilterGroup } from "@/components/ShopFilterGroup";
import { CatalogSearchTypeahead } from "@/components/CatalogSearchTypeahead";
import { StorefrontCommerceAlert } from "@/components/StorefrontCommerceAlert";
import {
  buildPageMetadata,
  SEO_KEYWORDS,
  SITE_DESCRIPTION,
} from "@/lib/seo";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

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
    const allowedQueryKeys = new Set([
      "category",
      "type",
      "finish",
      "brand",
      "tag",
      "pickupConfig",
      "bodyWood",
      "condition",
      "minPrice",
      "maxPrice",
      "sort",
      "offset",
      "q",
    ]);
    const canonical = new URLSearchParams();
    const invalidKeys = new Set(diagnostics.invalidKeys);
    for (const [key, value] of Object.entries(sp)) {
      if (
        key === "locale" ||
        (key === "category" && q.category) ||
        !allowedQueryKeys.has(key) ||
        invalidKeys.has(key)
      )
        continue;
      if (typeof value === "string" && value.trim()) canonical.set(key, value);
    }
    redirect(canonical.toString() ? `/shop?${canonical}` : "/shop");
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

  const [pageRes, catRes, facetRes] = await Promise.all([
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
      revalidate: 0,
    }),
    fetchCategorySummaries(),
    fetchVariantFacets(category),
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
  const categories =
    catRes.kind === "ok"
      ? catRes.summaries
      : ([] as Extract<typeof catRes, { kind: "ok" }>["summaries"]);
  const cmsCategory = category
    ? await loadCmsCategoryContentPublic(
        category,
        cmsLocale,
        categories.find((item) => item.handle === category)?.id,
      )
    : null;
  const facets =
    facetRes.kind === "ok"
      ? facetRes.facets
      : {
          types: [] as string[],
          finishes: [] as string[],
          brands: [] as string[],
          tags: [] as string[],
          pickupConfigs: [] as string[],
          bodyWoods: [] as string[],
          conditions: [] as string[],
        };

  const sidebarWarning = secondaryCommerceFailure(catRes, facetRes);

  const hasMore = offset + products.length < total;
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
        <ShopFilterDrawer activeFilterCount={activeFilterCount}>
          <aside className="w-full space-y-5 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm lg:p-5">
            <ShopFilterGroup title="Type" defaultOpen>
              {facets.types.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  No types in this view.
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {facets.types.map((t) => {
                    const active = type === t;
                    return (
                      <Link
                        key={t}
                        href={h({
                          type: active ? undefined : t,
                          finish,
                          pickupConfig,
                          bodyWood,
                          condition,
                        })}
                        aria-current={active ? "page" : undefined}
                        className={`aspect-square flex items-center justify-center text-[10px] font-bold transition-colors rounded ${
                          active
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container-low hover:bg-primary hover:text-on-primary"
                        }`}
                      >
                        {t}
                      </Link>
                    );
                  })}
                </div>
              )}
            </ShopFilterGroup>

            <ShopFilterGroup title="Finish">
              {facets.finishes.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  No finishes in this view.
                </p>
              ) : (
                <div className="space-y-2">
                  {facets.finishes.map((col) => {
                    const active = finish === col;
                    return (
                      <Link
                        key={col}
                        href={h({
                          type,
                          finish: active ? undefined : col,
                          pickupConfig,
                          bodyWood,
                          condition,
                        })}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-11 items-center gap-3 w-full group rounded px-1 py-0.5 -mx-1 lg:min-h-9 ${
                          active ? "ring-1 ring-primary" : ""
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-outline-variant shrink-0"
                          style={{
                            backgroundColor: cssColorForVariantColorLabel(col),
                          }}
                        />
                        <span className="text-xs font-medium text-on-surface-variant group-hover:text-primary transition-colors uppercase tracking-wider">
                          {col}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </ShopFilterGroup>

            <ShopFilterGroup title="Brand">
              {facets.brands.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Set brand on products in store metadata to filter here.
                </p>
              ) : (
                <ul className="space-y-1">
                  {facets.brands.map((b) => {
                    const active = brand === b;
                    return (
                      <li key={b}>
                        <Link
                          href={h({
                            brand: active ? undefined : b,
                            pickupConfig,
                            bodyWood,
                            condition,
                          })}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-11 items-center text-sm lg:min-h-9 ${
                            active
                              ? "font-medium text-primary"
                              : "text-on-surface-variant hover:text-primary"
                          }`}
                        >
                          {b}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ShopFilterGroup>

            <ShopFilterGroup title="Tag">
              {facets.tags.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  POS tags will appear here when products are tagged.
                </p>
              ) : (
                <ul className="space-y-1">
                  {facets.tags.map((value) => {
                    const active = tag === value;
                    return (
                      <li key={value}>
                        <Link
                          href={h({ tag: active ? undefined : value })}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-11 items-center text-sm lg:min-h-9 ${active ? "font-medium text-primary" : "text-on-surface-variant hover:text-primary"}`}
                        >
                          {value}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ShopFilterGroup>

            <ShopFilterGroup title="Price (PHP)">
              <ShopPriceRangeForm
                category={category}
                type={type}
                finish={finish}
                brand={brand}
                pickupConfig={pickupConfig}
                bodyWood={bodyWood}
                condition={condition}
                sort={sort}
                search={searchQ}
                minPrice={minPrice}
                maxPrice={maxPrice}
              />
            </ShopFilterGroup>

            <ShopFilterGroup title="Pickup config">
              {facets.pickupConfigs.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Add pickup config metadata to variants to filter here.
                </p>
              ) : (
                <ul className="space-y-1">
                  {facets.pickupConfigs.map((value) => {
                    const active = pickupConfig === value;
                    return (
                      <li key={value}>
                        <Link
                          href={h({
                            pickupConfig: active ? undefined : value,
                          })}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-11 items-center text-sm lg:min-h-9 ${
                            active
                              ? "font-medium text-primary"
                              : "text-on-surface-variant hover:text-primary"
                          }`}
                        >
                          {value}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ShopFilterGroup>

            <ShopFilterGroup title="Body wood">
              {facets.bodyWoods.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Add body wood metadata to variants to filter here.
                </p>
              ) : (
                <ul className="space-y-1">
                  {facets.bodyWoods.map((value) => {
                    const active = bodyWood === value;
                    return (
                      <li key={value}>
                        <Link
                          href={h({
                            bodyWood: active ? undefined : value,
                          })}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-11 items-center text-sm lg:min-h-9 ${
                            active
                              ? "font-medium text-primary"
                              : "text-on-surface-variant hover:text-primary"
                          }`}
                        >
                          {value}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ShopFilterGroup>

            <ShopFilterGroup title="Condition">
              {facets.conditions.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Add condition metadata to variants to filter here.
                </p>
              ) : (
                <ul className="space-y-1">
                  {facets.conditions.map((value) => {
                    const active = condition === value;
                    return (
                      <li key={value}>
                        <Link
                          href={h({
                            condition: active ? undefined : value,
                          })}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-11 items-center text-sm lg:min-h-9 ${
                            active
                              ? "font-medium text-primary"
                              : "text-on-surface-variant hover:text-primary"
                          }`}
                        >
                          {value}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ShopFilterGroup>
          </aside>
        </ShopFilterDrawer>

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
                href={searchQ ? h({ search: undefined, offset: 0 }) : "/shop"}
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
                Showing {offset + 1}–{Math.min(offset + products.length, total)}{" "}
                of {total}
              </p>
              <nav
                aria-label="Shop pages"
                className="flex flex-wrap items-center justify-center gap-3"
              >
                {offset > 0 ? (
                  <Link
                    href={h({ offset: Math.max(0, offset - limit) })}
                    rel="prev"
                    aria-label="Previous shop page"
                    className="inline-flex min-h-11 items-center border border-outline-variant/50 px-6 py-3 text-xs font-bold uppercase tracking-[0.2em] text-primary transition-colors hover:border-primary"
                  >
                    Previous page
                  </Link>
                ) : null}
                {hasMore ? (
                  <Link
                    href={h({ offset: offset + limit })}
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
      </div>
      </main>
    </CmsEditableStorefrontPage>
  );
}
