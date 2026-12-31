/**
 * Worker-native storefront catalog queries.
 *
 * The storefront reads published catalog data exclusively through the Worker
 * API; no legacy commerce runtime is involved.
 */
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { workerApiBaseUrl, workerApiUrl } from "./worker-api-url";
import type { Product } from "@universal-music-store/types";
import { catalogProductFromSourceRaw } from "./catalog-source-mapper";
import { readResponseJson } from "./read-response-json";

export type CatalogQuery = {
  limit?: number;
  offset?: number;
  /** Resolve a bounded set of published product handles in one catalog read. */
  handles?: string[];
  /** Resolve a bounded set of published product names in one catalog read. */
  names?: string[];
  category?: string;
  type?: string;
  finish?: string;
  brand?: string;
  tag?: string;
  pickupConfig?: string;
  bodyWood?: string;
  condition?: string;
  skillLevel?: string;
  shippingSpeed?: string;
  minPrice?: number;
  maxPrice?: number;
  q?: string;
  sort?: "newest" | "name_asc" | "price_asc" | "price_desc";
  /** Refresh image metadata from the provider while keeping the catalog projection authoritative. */
  fresh?: boolean;
  /** Include the shared category/facet metadata needed by the shop page. */
  includeMetadata?: boolean;
  /** Skip the global filtered count when the caller only renders products. */
  includeCount?: boolean;
  /** Request the bounded product identity projection used by sitemap generation. */
  slugOnly?: boolean;
  revalidate?: number;
};

export type CommerceFetchFailure =
  | { kind: "misconfigured"; detail: string }
  | { kind: "service_error"; message: string };

export type ProductsPageResult =
  | { kind: "ok"; products: Product[]; total: number; catalogMetadata?: CatalogMetadata }
  | CommerceFetchFailure;

export type ProductBySlugResult =
  | { kind: "ok"; product: Product }
  | CommerceFetchFailure
  | { kind: "not_found" };

type CategorySummary = {
  id: string;
  handle: string;
  category: string;
  count: number;
  parentId: string | null;
};

type CatalogFacets = {
  types: string[];
  finishes: string[];
  brands: string[];
  tags: string[];
  pickupConfigs: string[];
  bodyWoods: string[];
  conditions: string[];
  skillLevels: string[];
  shippingSpeeds: string[];
};

type CatalogMetadata = {
  categories: CategorySummary[];
  facets: CatalogFacets;
  quality: {
    rawProducts: number;
    mappedProducts: number;
    facetValuesSeen: number;
    invalidFacetValues: number;
  };
};

type CategorySummariesPayload = {
  categories?: Array<{
    id?: string;
    handle?: string;
    category?: string;
    count?: number;
    parentId?: string | null;
  }>;
};

type VariantFacetsPayload = {
  facets?: Record<string, unknown>;
  quality?: {
    rawProducts?: number;
    mappedProducts?: number;
    facetValuesSeen?: number;
    invalidFacetValues?: number;
  };
};

const emptyFacets: CatalogFacets = {
  types: [],
  finishes: [],
  brands: [],
  tags: [],
  pickupConfigs: [],
  bodyWoods: [],
  conditions: [],
  skillLevels: [],
  shippingSpeeds: [],
};

export type CategorySummariesResult =
  | { kind: "ok"; summaries: CategorySummary[]; fetchedAt?: string }
  | CommerceFetchFailure;

export type VariantFacetsResult =
  | {
      kind: "ok";
      facets: {
        types: string[];
        finishes: string[];
        brands: string[];
        tags: string[];
        pickupConfigs: string[];
        bodyWoods: string[];
        conditions: string[];
        skillLevels: string[];
        shippingSpeeds: string[];
      };
      quality: {
        rawProducts: number;
        mappedProducts: number;
        facetValuesSeen: number;
        invalidFacetValues: number;
      };
    }
  | CommerceFetchFailure;

export type FeaturedProductsResult =
  | { kind: "ok"; products: Product[] }
  | CommerceFetchFailure;

export type ProductSlugsResult =
  | { kind: "ok"; slugs: string[] }
  | CommerceFetchFailure;

type WorkerCatalogProduct = {
  id?: string;
  title?: string;
  handle?: string;
  subtitle?: string | null;
  description?: string | null;
  thumbnail?: string | null;
  images?: Array<
    { url?: string; alt?: string; alt_text?: string } | string
  > | null;
  status?: string;
  created_at?: string | null;
  metadata?: Record<string, unknown> | null;
  categories?: Array<{ id?: string; name?: string; handle?: string } | null> | null;
  variants?: Array<Record<string, unknown>> | null;
};

function misconfigured(detail: string): CommerceFetchFailure {
  return { kind: "misconfigured", detail };
}

const ACCESSORY_TERMS = [
  "capo",
  "cable",
  "pick",
  "string",
  "wrench",
  "allen",
  "bag",
  "strap",
  "stand",
  "tuner",
];

function sourceCategory(raw: WorkerCatalogProduct): string {
  const metadata = raw.metadata;
  const product = metadata?.product;
  const nestedCategories =
    product && typeof product === "object" && !Array.isArray(product)
      ? (product as { categories?: unknown }).categories
      : undefined;
  const categoryValues = [
    metadata?.category,
    metadata?.category_name,
    metadata?.categoryName,
    ...(Array.isArray(nestedCategories)
      ? nestedCategories.flatMap((value) => {
          if (typeof value === "string") return [value];
          if (value && typeof value === "object" && !Array.isArray(value)) {
            const row = value as { name?: unknown; handle?: unknown };
            return [row.name, row.handle].filter(
              (item): item is string => typeof item === "string",
            );
          }
          return [];
        })
      : []),
  ];
  return (
    categoryValues
      .find(
        (value): value is string =>
          typeof value === "string" && Boolean(value.trim()),
      )
      ?.trim() ?? ""
  );
}

function matchesCatalogCategory(
  product: Product,
  raw: WorkerCatalogProduct | null,
  category: string,
): boolean {
  const wanted = category.trim().toLowerCase();
  const explicit = (
    product.category || (raw ? sourceCategory(raw) : "")
  ).toLowerCase();
  if (explicit)
    return (
      explicit === wanted ||
      explicit.includes(wanted) ||
      wanted.includes(explicit)
    );

  // The current POS feed has no category metadata. Keep the storefront usable
  // until that metadata is backfilled by using the source's stable naming
  // convention for instruments and known accessory terms.
  const name = product.name.trim().toLowerCase();
  if (wanted === "guitars" || wanted === "guitar")
    return name.includes("guitar") || /^v(?:-|\s)/i.test(product.name.trim());
  if (wanted === "accessories" || wanted === "accessory")
    return ACCESSORY_TERMS.some((term) => name.includes(term));
  return false;
}

const CATALOG_REQUEST_TIMEOUT_MS = 8_000;

type CatalogRequestInit = RequestInit & {
  next?: { revalidate?: number; tags?: string[] };
};

function fetchCatalog(
  input: string,
  init?: CatalogRequestInit,
): Promise<Response> {
  return fetch(input, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(CATALOG_REQUEST_TIMEOUT_MS),
  });
}

function catalogServiceError(error: unknown): CommerceFetchFailure {
  const message = error instanceof Error ? error.message : String(error);
  if (/invalid url/i.test(message)) {
    return misconfigured("Worker API URL is missing or invalid. Set API_URL.");
  }
  return { kind: "service_error", message };
}

function cacheFingerprint(): string {
  return createHash("sha256")
    .update(`worker-v1|${workerApiBaseUrl() ?? ""}`)
    .digest("hex")
    .slice(0, 12);
}

export function sortImageAvailableFirst(left: Product, right: Product): number {
  return Number(right.images.length > 0) - Number(left.images.length > 0);
}

function cacheTags(options: CatalogQuery): string[] {
  const tags = ["catalog:list"];
  if (options.category?.trim())
    tags.push(`collection:${options.category.trim().toLowerCase()}`);
  if (options.q?.trim()) tags.push("catalog:search");
  if (options.tag?.trim()) tags.push(`catalog:tag:${options.tag.trim().toLowerCase()}`);
  return tags;
}

async function cacheSuccessfulRead<T extends { kind: string }>(
  loader: () => Promise<T>,
  keyParts: string[],
  options: { revalidate: number; tags: string[] },
): Promise<T> {
  if (options.revalidate <= 0) return loader();
  try {
    const cached = unstable_cache(
      async () => {
        const result = await loader();
        return result.kind === "ok" ? result : null;
      },
      keyParts,
      options,
    );
    return (await cached()) ?? loader();
  } catch {
    // Route-handler unit tests and non-Next runtimes do not provide the
    // incremental cache. The Worker remains the source of truth in that
    // case; bypass only the optional framework cache adapter.
    return loader();
  }
}

export function mapWorkerCatalogProduct(
  raw: WorkerCatalogProduct,
  options: { preserveEmptyVariants?: boolean } = {},
): Product | null {
  if (!raw.id || !raw.title || !raw.handle) return null;
  const variants = (raw.variants ?? []).map((variant) => ({
    ...variant,
    product_id: raw.id,
    options: Array.isArray(variant.options) ? variant.options : [],
  }));
  const metadataProduct = raw.metadata?.product;
  const metadataProductImages =
    metadataProduct &&
    typeof metadataProduct === "object" &&
    !Array.isArray(metadataProduct)
      ? ((
          metadataProduct as {
            images?: WorkerCatalogProduct["images"];
            image?: WorkerCatalogProduct["images"];
          }
        ).images ??
        (metadataProduct as { image?: WorkerCatalogProduct["images"] }).image)
      : undefined;
  const sourceImages = raw.images?.length
    ? raw.images
    : Array.isArray(raw.metadata?.images)
      ? (raw.metadata.images as WorkerCatalogProduct["images"])
      : metadataProductImages;
  const images = (sourceImages ?? []).flatMap((image) => {
    if (typeof image === "string")
      return image.trim() ? [{ url: image.trim() }] : [];
    return image?.url?.trim()
      ? [{ url: image.url.trim(), alt: image.alt ?? image.alt_text }]
      : [];
  });
  return catalogProductFromSourceRaw({
    id: raw.id,
    title: raw.title,
    handle: raw.handle,
    subtitle: raw.subtitle ?? null,
    description: raw.description ?? null,
    thumbnail: raw.thumbnail ?? null,
    status: raw.status ?? "published",
    created_at: raw.created_at ?? null,
    metadata: raw.metadata ?? null,
    images: images.length
      ? images
      : raw.thumbnail
        ? [{ url: raw.thumbnail }]
        : [],
    categories: raw.categories ?? [],
    variants,
  } as never, options);
}

export async function fetchWorkerProducts(
  limit: number,
  options: CatalogQuery,
): Promise<ProductsPageResult> {
  const base = workerApiUrl("/store/pancake/catalog");
  if (!base)
    return misconfigured("Set API_URL to the deployed Worker address.");
  const requestedLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
  const params = new URLSearchParams({
    limit: String(requestedLimit),
    offset: String(options.offset ?? 0),
  });
  if (options.q?.trim()) params.set("q", options.q.trim());
  const handles = [...new Set(
    (options.handles ?? [])
      .map((handle) => handle.trim().toLowerCase())
      .filter((handle) => handle.length > 0 && handle.length <= 160),
  )].slice(0, 8);
  if (handles.length) params.set("handles", handles.join(","));
  const names = [...new Set(
    (options.names ?? [])
      .map((name) => name.trim())
      .filter((name) => name.length > 0 && name.length <= 160),
  )].slice(0, 50);
  if (names.length) params.set("names", JSON.stringify(names));
  const category = options.category?.trim().toLowerCase();
  const localCategoryFilter =
    category === "guitars" ||
    category === "guitar" ||
    category === "accessories" ||
    category === "accessory";
  if (options.category?.trim() && !localCategoryFilter)
    params.set("category", options.category.trim());
  if (
    options.sort === "name_asc" ||
    options.sort === "newest" ||
    options.sort === "price_asc" ||
    options.sort === "price_desc"
  )
    params.set("sort", options.sort);
  if (options.brand?.trim()) params.set("brand", options.brand.trim());
  if (options.tag?.trim()) params.set("tag", options.tag.trim());
  if (options.minPrice != null && Number.isFinite(options.minPrice))
    params.set("minPrice", String(options.minPrice));
  if (options.maxPrice != null && Number.isFinite(options.maxPrice))
    params.set("maxPrice", String(options.maxPrice));
  if (options.type?.trim()) params.set("type", options.type.trim());
  if (options.finish?.trim()) params.set("finish", options.finish.trim());
  if (options.pickupConfig?.trim())
    params.set("pickupConfig", options.pickupConfig.trim());
  if (options.bodyWood?.trim()) params.set("bodyWood", options.bodyWood.trim());
  if (options.condition?.trim())
    params.set("condition", options.condition.trim());
  if (options.skillLevel?.trim())
    params.set("skillLevel", options.skillLevel.trim());
  if (options.shippingSpeed?.trim())
    params.set("shippingSpeed", options.shippingSpeed.trim());
  if (options.fresh || options.revalidate === 0) params.set("fresh", "1");
  if (options.includeMetadata) params.set("includeMetadata", "1");
  if (options.includeCount === false) params.set("includeCount", "0");
  if (options.slugOnly) params.set("projection", "slugs");
  const request = async (requestParams: URLSearchParams) =>
    fetchCatalog(`${base}?${requestParams}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  try {
    let usedCategoryFallback = localCategoryFilter;
    let responseParams = new URLSearchParams(params);
    if (localCategoryFilter) {
      responseParams.set("limit", "100");
      responseParams.set("offset", "0");
    }
    let response = await request(responseParams);
    if (!response.ok && options.category?.trim()) {
      await response.body?.cancel();
      usedCategoryFallback = true;
      responseParams = new URLSearchParams(params);
      responseParams.delete("category");
      responseParams.set("limit", "100");
      responseParams.set("offset", "0");
      response = await request(responseParams);
    }
    if (!response.ok)
      return {
        kind: "service_error",
        message: `Worker catalog returned ${response.status}`,
      };
    const payload = await readResponseJson(
      response,
      {} as {
        products?: WorkerCatalogProduct[];
        count?: number;
        catalogMetadata?: {
          categories?: CategorySummariesPayload["categories"];
          facets?: Record<string, unknown>;
          quality?: VariantFacetsPayload["quality"];
        };
      },
    );
    if (!Array.isArray(payload.products)) {
      return {
        kind: "service_error",
        message: "Worker catalog returned an invalid or oversized response",
      };
    }
    const products = (payload.products ?? []).reduce<Product[]>(
      (matches, rawProduct) => {
        const product = mapWorkerCatalogProduct(rawProduct, {
          preserveEmptyVariants: options.slugOnly,
        });
        if (
          product &&
          (!usedCategoryFallback ||
            matchesCatalogCategory(product, rawProduct, options.category ?? ""))
        )
          matches.push(product);
        return matches;
      },
      [],
    );
    const orderedProducts = [...products].sort(sortImageAvailableFirst);
    const visibleProducts = usedCategoryFallback
      ? orderedProducts.slice(
          options.offset ?? 0,
          (options.offset ?? 0) + requestedLimit,
        )
      : orderedProducts.slice(0, requestedLimit);
    const catalogMetadata = payload.catalogMetadata
      ? {
          categories: (payload.catalogMetadata.categories ?? []).flatMap((category) => {
            if (!category?.id || !category.handle || !category.category) return [];
            return [{
              id: category.id,
              handle: category.handle,
              category: category.category,
              count: Number(category.count ?? 0),
              parentId: category.parentId ?? null,
            }];
          }),
          facets: {
            ...emptyFacets,
            ...Object.fromEntries(
              Object.entries(payload.catalogMetadata.facets ?? {}).map(([key, values]) => [
                key,
                Array.isArray(values)
                  ? [...new Set(values.filter((value): value is string => typeof value === "string").map((value) => value.trim()).filter(Boolean))]
                  : [],
              ]),
            ),
          } as CatalogFacets,
          quality: {
            rawProducts: Number(payload.catalogMetadata.quality?.rawProducts ?? 0),
            mappedProducts: Number(payload.catalogMetadata.quality?.mappedProducts ?? 0),
            facetValuesSeen: Number(payload.catalogMetadata.quality?.facetValuesSeen ?? 0),
            invalidFacetValues: Number(payload.catalogMetadata.quality?.invalidFacetValues ?? 0),
          },
        }
      : undefined;
    return {
      kind: "ok",
      products: visibleProducts,
      total: usedCategoryFallback
        ? products.length
        : Number(payload.count ?? products.length),
      ...(catalogMetadata ? { catalogMetadata } : {}),
    };
  } catch (error) {
    return catalogServiceError(error);
  }
}

const productPageInFlight = new Map<string, Promise<ProductsPageResult>>();

export async function fetchProductsPage(
  limit: number,
  options: CatalogQuery = {},
): Promise<ProductsPageResult> {
  if (!workerApiBaseUrl())
    return misconfigured("Set API_URL to the deployed Worker address.");
  const normalized = Object.fromEntries(
    Object.entries(options).map(([key, value]) => [
      key,
      typeof value === "string" ? value.trim() || undefined : value,
    ]),
  ) as CatalogQuery;
  const key = JSON.stringify([limit, normalized]);
  const inFlight = productPageInFlight.get(key);
  if (inFlight) return inFlight;
  const request = cacheSuccessfulRead<ProductsPageResult>(
    () => fetchWorkerProducts(limit, normalized),
    [
      "storefront-worker-products-v1",
      cacheFingerprint(),
      String(limit),
      JSON.stringify(normalized),
    ],
    // POS is the sellability source of truth. Do not let an ISR snapshot hide
    // a stock, price, mapping, or image change from the storefront. Callers
    // may opt into a bounded cache only for explicitly non-critical reads.
    { revalidate: normalized.revalidate ?? 0, tags: cacheTags(normalized) },
  ).finally(() => productPageInFlight.delete(key));
  productPageInFlight.set(key, request);
  return request;
}

export async function fetchFeaturedProducts(
  limit = 4,
  options: Pick<CatalogQuery, "revalidate" | "fresh"> = {},
): Promise<FeaturedProductsResult> {
  const result = await fetchProductsPage(Math.max(limit * 6, 24), {
    sort: "newest",
    includeCount: false,
    // Published projection images are the storefront read source of truth.
    // Live POS refresh is opt-in because it adds provider latency to every
    // homepage/promotions request.
    ...(options.fresh ? { fresh: true } : {}),
    revalidate: options.revalidate,
  });
  if (result.kind !== "ok") return result;
  const guitarProducts = result.products
    .filter((product) => matchesCatalogCategory(product, null, "guitars"))
    .sort((left, right) => Number(right.images.length > 0) - Number(left.images.length > 0))
    .slice(0, limit);
  // Keep an isolated preview tenant useful when its smoke fixtures do not
  // carry production guitar taxonomy. Production still prefers guitars; the
  // fallback prevents a healthy sellable catalog from rendering empty.
  const selected = (guitarProducts.length > 0 ? guitarProducts : result.products)
    .slice(0, limit);
  return {
    kind: "ok",
    products: selected,
  };
}

export async function fetchRelatedProducts(
  current: Product,
  limit = 4,
  options: { fallbackCategory?: boolean } = {},
): Promise<FeaturedProductsResult> {
  const fallbackCategory = options.fallbackCategory !== false;
  const explicitHandles = [...new Set(
    current.relatedHandles
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  )].slice(0, 8);
  const relatedResult = explicitHandles.length
    ? await fetchProductsPage(explicitHandles.length, {
        handles: explicitHandles,
        includeCount: false,
        revalidate: 30,
      })
    : { kind: "ok" as const, products: [] };
  const relatedByHandle = new Map(
    relatedResult.kind === "ok"
      ? relatedResult.products.flatMap((product) => [
          [product.slug.trim().toLowerCase(), product] as const,
          [product.id.trim().toLowerCase(), product] as const,
        ])
      : [],
  );
  const related = explicitHandles.flatMap((handle) => {
    const product = relatedByHandle.get(handle);
    return product && product.id !== current.id ? [product] : [];
  });
  if (!fallbackCategory || related.length >= limit || !current.category?.trim())
    return { kind: "ok", products: related.slice(0, limit) };
  const catalog = await fetchProductsPage(limit + 10, {
    category: current.category,
    includeCount: false,
  });
  if (catalog.kind !== "ok") return catalog;
  return {
    kind: "ok",
    products: [
      ...related,
      ...catalog.products.filter((product) => product.id !== current.id),
    ].slice(0, limit),
  };
}

const productBySlugInFlight = new Map<string, Promise<ProductBySlugResult>>();

async function fetchProductBySlugUncoalesced(
  slug: string,
): Promise<ProductBySlugResult> {
  const requestedSlug = slug.trim().toLowerCase();
  const base = workerApiUrl("/store/pancake/products");
  if (!base)
    return misconfigured("Set API_URL to the deployed Worker address.");

  async function requestProduct(identifier: string) {
    return fetchCatalog(`${base}/${encodeURIComponent(identifier)}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
  }

  try {
    let response = await requestProduct(slug);
    if (response.status === 404) {
      // Some Worker catalog snapshots expose a short public handle in the
      // listing but require the source product id for the detail endpoint.
      // Resolve that mismatch through the bounded published catalog lookup.
      await response.body?.cancel();
      const index = await fetchProductsPage(1, {
        handles: [requestedSlug],
      });
      if (index.kind !== "ok") return index;
      const indexedProduct = index.products.find(
        (product) => product.slug.trim().toLowerCase() === requestedSlug,
      );
      if (!indexedProduct) return { kind: "not_found" };
      response = await requestProduct(indexedProduct.id);
    }
    if (response.status === 404) return { kind: "not_found" };
    if (!response.ok)
      return {
        kind: "service_error",
        message: `Worker catalog returned ${response.status}`,
      };
    const payload = await readResponseJson(
      response,
      {} as {
        product?: WorkerCatalogProduct;
      },
    );
    const product = payload.product
      ? mapWorkerCatalogProduct(payload.product)
      : null;
    // Never render a different product at the requested URL. This protects
    // the PDP, metadata, reviews, and structured data when a stale catalog
    // index or upstream handle lookup returns the wrong record.
    if (product && product.slug.trim().toLowerCase() !== requestedSlug)
      return { kind: "not_found" };
    return product ? { kind: "ok", product } : { kind: "not_found" };
  } catch (error) {
    return catalogServiceError(error);
  }
}

export function fetchProductBySlug(slug: string): Promise<ProductBySlugResult> {
  const key = slug.trim().toLowerCase();
  const inFlight = productBySlugInFlight.get(key);
  if (inFlight) return inFlight;
  const request = fetchProductBySlugUncoalesced(slug).finally(() => {
    if (productBySlugInFlight.get(key) === request) productBySlugInFlight.delete(key);
  });
  productBySlugInFlight.set(key, request);
  return request;
}

const categorySummariesInFlight = new Map<string, Promise<CategorySummariesResult>>();
const variantFacetsInFlight = new Map<string, Promise<VariantFacetsResult>>();

export async function fetchCategorySummaries(
  revalidate = 60,
): Promise<CategorySummariesResult> {
  const base = workerApiUrl("/store/pancake/catalog/categories");
  if (!base)
    return misconfigured("Set API_URL to the deployed Worker address.");
  const key = `${base}|${revalidate}`;
  const inFlight = categorySummariesInFlight.get(key);
  if (inFlight) return inFlight;
  const request = cacheSuccessfulRead<CategorySummariesResult>(
    async () => {
      try {
        const response = await fetchCatalog(base, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok)
          return {
            kind: "service_error",
            message: `Worker catalog categories returned ${response.status}`,
          } satisfies CommerceFetchFailure;
        const payload = await readResponseJson(response, {} as CategorySummariesPayload);
        const summaries = (payload.categories ?? []).flatMap((category) => {
          if (!category.id || !category.handle || !category.category) return [];
          return [
            {
              id: category.id,
              handle: category.handle,
              category: category.category,
              count: Number(category.count ?? 0),
              parentId: category.parentId ?? null,
            },
          ];
        });
        return { kind: "ok", summaries, fetchedAt: new Date().toISOString() };
      } catch (error) {
        return catalogServiceError(error);
      }
    },
    ["storefront-worker-catalog-categories-v1", cacheFingerprint()],
    { revalidate, tags: ["storefront:catalog-categories"] },
  ).finally(() => {
    if (categorySummariesInFlight.get(key) === request)
      categorySummariesInFlight.delete(key);
  });
  categorySummariesInFlight.set(key, request);
  return request;
}

export async function fetchVariantFacets(
  category?: string,
  revalidate = 60,
): Promise<VariantFacetsResult> {
  const base = workerApiUrl("/store/pancake/catalog/facets");
  if (!base)
    return misconfigured("Set API_URL to the deployed Worker address.");
  const normalizedCategory = category?.trim() || "";
  const key = `${base}|${normalizedCategory}|${revalidate}`;
  const inFlight = variantFacetsInFlight.get(key);
  if (inFlight) return inFlight;
  const request = cacheSuccessfulRead<VariantFacetsResult>(
    async () => {
      const params = new URLSearchParams();
      if (normalizedCategory) params.set("category", normalizedCategory);
      try {
        const response = await fetchCatalog(`${base}?${params}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok)
          return {
            kind: "service_error",
            message: `Worker catalog facets returned ${response.status}`,
          } satisfies CommerceFetchFailure;
        const payload = await readResponseJson(response, {} as VariantFacetsPayload);
        const facets = {
          ...emptyFacets,
          ...Object.fromEntries(
            Object.entries(payload.facets ?? {}).map(([key, values]) => [
              key,
              Array.isArray(values)
                ? [
                    ...new Set(
                      values.flatMap((value) => {
                        if (typeof value !== "string") return [];
                        const normalized = value.trim();
                        return normalized ? [normalized] : [];
                      }),
                    ),
                  ]
                : [],
            ]),
          ),
        } as typeof emptyFacets;
        return {
          kind: "ok",
          facets,
          quality: {
            rawProducts: Number(payload.quality?.rawProducts ?? 0),
            mappedProducts: Number(payload.quality?.mappedProducts ?? 0),
            facetValuesSeen: Number(payload.quality?.facetValuesSeen ?? 0),
            invalidFacetValues: Number(payload.quality?.invalidFacetValues ?? 0),
          },
        };
      } catch (error) {
        return catalogServiceError(error);
      }
    },
    ["storefront-worker-catalog-facets-v1", cacheFingerprint(), normalizedCategory],
    { revalidate, tags: ["storefront:catalog-facets"] },
  ).finally(() => {
    if (variantFacetsInFlight.get(key) === request)
      variantFacetsInFlight.delete(key);
  });
  variantFacetsInFlight.set(key, request);
  return request;
}

export async function fetchProductSlugsForSitemapResult(
  maxItems?: number,
): Promise<ProductSlugsResult> {
  if (!workerApiBaseUrl())
    return misconfigured("Set API_URL to the deployed Worker address.");
  const slugs: string[] = [];
  const seenSlugs = new Set<string>();
  // Product metadata is intentionally excluded here. The catalog's full card
  // projection can exceed the shared 1 MiB JSON safety limit even when the
  // catalog is healthy, while sitemap generation only needs the public slug.
  const pageSize = 100;
  for (
    let offset = 0;
    maxItems == null || slugs.length < maxItems;
    offset += pageSize
  ) {
    const result = await fetchWorkerProducts(pageSize, { offset, slugOnly: true });
    if (result.kind !== "ok") return result;
    for (const product of result.products)
      if (product.slug && !seenSlugs.has(product.slug)) {
        seenSlugs.add(product.slug);
        slugs.push(product.slug);
      }
    const targetCount = maxItems == null
      ? result.total
      : Math.min(maxItems, result.total);
    if (targetCount > 0) {
      if (slugs.length >= targetCount) break;
    } else if (result.products.length < pageSize) {
      break;
    }
  }
  return { kind: "ok", slugs: maxItems == null ? slugs : slugs.slice(0, maxItems) };
}

export async function fetchProductSlugsForSitemap(
  maxItems?: number,
): Promise<string[]> {
  const result = await fetchProductSlugsForSitemapResult(maxItems);
  return result.kind === "ok" ? result.slugs : [];
}
