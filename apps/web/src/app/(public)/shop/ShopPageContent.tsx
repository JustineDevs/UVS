import Link from "next/link";
import Image from "next/image";
import type { Product } from "@universal-music-store/types";
import type { CmsCategoryContentRow } from "@universal-music-store/platform-data";
import type { CommerceFetchFailure } from "@/lib/catalog-fetch";
import type { ShopQuery } from "@/lib/shop-url";
import { CmsBlocksRenderer } from "@/components/CmsBlocksRenderer";
import { StorefrontCommerceAlert } from "@/components/StorefrontCommerceAlert";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";
import { ShopSortSelect } from "@/components/ShopSortSelect";
import { ShopFilters, type ShopFacetValues } from "./ShopFilters";
import { CatalogSearchTypeahead } from "@/components/CatalogSearchTypeahead";
import { ShopProductResults } from "./ShopProductResults";

type ShopCategory = {
  id: string;
  handle: string;
  category: string;
  count: number;
};

type ShopPageContentProps = {
  category: string;
  searchQ?: string;
  type?: string;
  finish?: string;
  brand?: string;
  tag?: string;
  pickupConfig?: string;
  bodyWood?: string;
  condition?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: string;
  offset: number;
  limit: number;
  products: Product[];
  total: number;
  categories: ShopCategory[];
  facets: ShopFacetValues;
  cmsCategory: CmsCategoryContentRow | null;
  sidebarWarning: CommerceFetchFailure | null;
  activeFilterCount: number;
  href: (_patch: Partial<ShopQuery>) => string;
};

const DEFAULT_SHOP_CATEGORY = "guitars";

export async function ShopPageContent({
  category,
  searchQ,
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
  offset,
  limit,
  products,
  total,
  categories,
  facets,
  cmsCategory,
  sidebarWarning,
  activeFilterCount,
  href,
}: ShopPageContentProps): Promise<React.ReactElement> {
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
              alt={cmsCategory.banner_alt ?? `${category} collection banner`}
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
                Search results for <strong className="text-primary">{searchQ}</strong>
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
                    href={item.handle === DEFAULT_SHOP_CATEGORY ? "/shop" : href({ category: item.handle })}
                    aria-current={category === item.handle ? "page" : undefined}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      category === item.handle
                        ? "border-primary bg-primary text-on-primary"
                        : "border-outline-variant/30 bg-surface-container-lowest text-on-surface-variant hover:border-primary/50 hover:text-primary"
                    }`}
                  >
                    <span>{item.category}</span>
                    <span className="text-xs tabular-nums opacity-70">{item.count}</span>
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
              <p className="mb-2 text-sm font-semibold text-primary">Search products</p>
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
            href={href}
          />
          <ShopProductResults
            products={products}
            total={total}
            offset={offset}
            limit={limit}
            searchQ={searchQ}
            href={href}
          />
        </div>
      </main>
    </CmsEditableStorefrontPage>
  );
}
