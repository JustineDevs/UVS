import type { WorkerDatabaseClient } from "./database.ts";
import { withWorkerTransaction } from "./database.ts";
import { createCommerceJob, type CommerceJob, type WorkerQueue } from "./queue.ts";
import { verifyWorkerBearerToken, type WorkerAuthClaims } from "./auth.ts";
import { assertConfiguredPancakeShop, configuredPancakeShopId } from "./pancake-environment.ts";

const PANCAKE_CATALOG_PREVIEW_SCHEMA = "pancake.catalog.preview.v1" as const;
const PANCAKE_CATALOG_BODY_LIMIT = 32 * 1024;
const DEFAULT_BASE = "https://pos.pages.fm/api/v1";
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const APPROVED_PRODUCT_IMAGE_FALLBACK = "/brand/uvs-logo-mark.png";
const PUBLIC_CATALOG_CACHE_CONTROL =
  "public, max-age=30, s-maxage=60, stale-while-revalidate=300";
const CATALOG_METADATA_CACHE_TTL_MS = 30_000;

export type PancakeCatalogEnv = {
  APP_ENV?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  PANCAKE_POS_API_KEY?: string;
  PANCAKE_SHOP_ID?: string;
  PANCAKE_CATALOG_MAX_STALENESS_SECONDS?: string;
  PANCAKE_POS_CURRENCY?: string;
  PANCAKE_POS_PRICE_SCALE?: string;
  PANCAKE_POS_API_URL?: string;
  CMS_ADMIN_JWT_SECRET?: string;
  SUPABASE_URL?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  COMMERCE_QUEUE?: WorkerQueue;
  fetch?: typeof fetch;
};

export class PancakeApiError extends Error {
  readonly status?: number;
  readonly transient: boolean;
  constructor(public readonly code: string, _status?: number, _transient = false) {
    super(code);
    this.name = "PancakeApiError";
    this.status = _status;
    this.transient = _transient;
  }
}

function priceMinorUnitScale(currency: string): number {
  const normalized = currency.trim().toUpperCase();
  if (normalized === "PHP" || normalized === "VND") return 0;
  if (normalized === "PHP100" || normalized === "VND100") return 2;
  return 2;
}

type Product = Record<string, unknown>;
type Shop = { id: string; currency: string };

function record(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value); }
function text(value: unknown): string | null { return typeof value === "string" && value.trim() ? value.trim() : value == null ? null : String(value); }
function iso(value: unknown): string | null { const candidate = text(value); return candidate && Number.isFinite(Date.parse(candidate)) ? new Date(candidate).toISOString() : null; }
function number(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) ? value : typeof value === "string" && value.trim() && Number.isFinite(Number(value)) ? Number(value) : null; }
function json(value: Record<string, unknown>, status = 200, headers: Record<string, string> = {}): Response { return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } }); }

export function pancakeCatalogHealthError(
  env: Pick<PancakeCatalogEnv, "UVS_E2E_LOCAL" | "UVS_STRESS_PROFILE" | "PANCAKE_CATALOG_MAX_STALENESS_SECONDS">,
  binding: { reconcile_status?: string | null; reconcile_completed_at?: string | null; reconcile_last_fetched_count?: number | string | null },
): string | null {
  if (env.UVS_E2E_LOCAL === "1" && env.UVS_STRESS_PROFILE === "local-simulated") return null;
  if (binding.reconcile_status && binding.reconcile_status !== "completed") return binding.reconcile_status === "failed" ? "pancake_catalog_sync_failed" : "pancake_catalog_sync_pending";
  if (Object.prototype.hasOwnProperty.call(binding, "reconcile_last_fetched_count")) {
    const fetched = Number(binding.reconcile_last_fetched_count);
    if (!Number.isSafeInteger(fetched) || fetched <= 0) return "pancake_catalog_empty";
  }
  if (!Object.prototype.hasOwnProperty.call(binding, "reconcile_completed_at")) return null;
  const completedAt = binding.reconcile_completed_at ? Date.parse(binding.reconcile_completed_at) : Number.NaN;
  const configuredMax = Number(env.PANCAKE_CATALOG_MAX_STALENESS_SECONDS ?? 1800);
  const maxAgeMs = Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax * 1000 : 1_800_000;
  if (!Number.isFinite(completedAt) || Date.now() - completedAt > maxAgeMs) return "pancake_catalog_stale";
  return null;
}

function config(env: PancakeCatalogEnv): { key: string; base: URL; fetcher: typeof fetch } {
  const key = env.PANCAKE_POS_API_KEY?.trim();
  if (!key) throw new PancakeApiError("pancake_api_key_missing");
  return { key, base: new URL((env.PANCAKE_POS_API_URL?.trim() || DEFAULT_BASE).replace(/\/$/u, "")), fetcher: env.fetch ?? fetch };
}

async function readJson(response: Response): Promise<unknown> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_RESPONSE_BYTES) throw new PancakeApiError("pancake_response_too_large", 502);
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_RESPONSE_BYTES) throw new PancakeApiError("pancake_response_too_large", 502);
  try { return JSON.parse(new TextDecoder().decode(body)); } catch { throw new PancakeApiError("pancake_invalid_response", 502); }
}

async function request(env: PancakeCatalogEnv, path: string, params: Record<string, string> = {}): Promise<unknown> {
  const { key, base, fetcher } = config(env);
  const url = new URL(`${base.toString()}${path.startsWith("/") ? path : `/${path}`}`);
  url.searchParams.set("api_key", key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let response: Response;
  try { response = await fetcher(url, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(10_000) }); }
  catch (error) {
    console.error("pancake_upstream_fetch_failed", {
      path,
      name: error instanceof Error ? error.name : "unknown",
      message: error instanceof Error ? error.message.slice(0, 160) : "unknown",
    });
    throw new PancakeApiError("pancake_upstream_unavailable", 503, true);
  }
  if (!response.ok) {
    await response.body?.cancel();
    const transient = response.status === 429 || response.status >= 500;
    throw new PancakeApiError(response.status === 401 || response.status === 403 ? "pancake_unauthorized" : response.status === 404 ? "pancake_not_found" : transient ? "pancake_upstream_retryable" : "pancake_upstream_rejected", response.status, transient);
  }
  return readJson(response);
}

function listFrom(value: unknown, key: string): unknown[] {
  if (Array.isArray(value)) return value;
  if (record(value) && Array.isArray(value[key])) return value[key];
  if (record(value) && Array.isArray(value.data)) return value.data;
  return [];
}

export function createPancakeCatalogClient(env: PancakeCatalogEnv) {
  const runtimeShop = () => {
    const configured = configuredPancakeShopId(env);
    if (!configured) throw new PancakeApiError("pancake_shop_not_configured", 503);
    const result = assertConfiguredPancakeShop(env, configured);
    if (!result.ok) throw new PancakeApiError(result.code, result.code === "pancake_shop_not_allowed" ? 403 : 503);
    return result.shopId;
  };
  const allowedShop = (shopId: string) => {
    const result = assertConfiguredPancakeShop(env, shopId);
    if (!result.ok) throw new PancakeApiError(result.code, result.code === "pancake_shop_not_allowed" ? 403 : 503);
    return result.shopId;
  };
  return {
    async listShops(): Promise<Shop[]> {
      const runtimeConfiguredShop = runtimeShop();
      const body = await request(env, "/shops");
      return listFrom(body, "shops").flatMap((item) => {
        if (!record(item) || item.id == null || String(item.id) !== runtimeConfiguredShop) return [];
        return [{ id: String(item.id), currency: text(item.currency_code ?? item.currency ?? item.currencyCode) ?? "PHP" }];
      });
    },
    async getShop(shopId: string): Promise<Shop> {
      const shop = (await this.listShops()).find((item) => item.id === allowedShop(shopId));
      if (!shop) throw new PancakeApiError("pancake_shop_not_found", 404);
      return shop;
    },
    async listProductsPage(shopId: string, options: { updatedSince?: string; limit?: number; page?: number } = {}): Promise<{ products: Product[]; page: number; totalPages: number }> {
      shopId = allowedShop(shopId);
      const pageSize = Math.min(Math.max(options.limit ?? 100, 1), 100);
      const page = Math.max(1, Math.trunc(options.page ?? 1));
      const body = await request(env, `/shops/${encodeURIComponent(shopId)}/products/variations`, { page_number: String(page), page_size: String(pageSize), ...(options.updatedSince ? { updated_since: options.updatedSince } : {}) });
      const rawTotalPages = record(body) ? number(body.total_pages) : null;
      const rawTotalEntries = record(body) ? number(body.total_entries) : null;
      const totalPages = rawTotalPages ?? (rawTotalEntries == null ? null : Math.ceil(rawTotalEntries / pageSize));
      return { products: listFrom(body, "products").filter(record), page, totalPages: totalPages && totalPages >= page ? Math.min(Math.trunc(totalPages), 10_000) : page };
    },
    async listProducts(shopId: string, options: { updatedSince?: string; limit?: number } = {}): Promise<Product[]> {
      const products: Product[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const result = await this.listProductsPage(shopId, { ...options, page });
        products.push(...result.products);
        totalPages = result.totalPages;
        page += 1;
      } while (page <= totalPages);
      return products;
    },
    async getProduct(shopId: string, productId: string): Promise<Product> {
      shopId = allowedShop(shopId);
      const products = await this.listProducts(shopId);
      const found = products.find((item) => String(item.product_id ?? item.id ?? (record(item.product) ? item.product.id : "")) === productId);
      if (!found) throw new PancakeApiError("pancake_product_not_found", 404);
      return found;
    },
  };
}

function decimal(value: unknown, scale: number): string | null {
  const source = text(value); if (!source || !/^-?\d+(?:\.\d+)?$/.test(source)) return null;
  const negative = source.startsWith("-"); const unsigned = negative ? source.slice(1) : source; const [whole, fraction = ""] = unsigned.split(".");
  const rounded = fraction.padEnd(scale, "0").slice(0, scale); return `${negative ? "-" : ""}${whole}${scale ? `.${rounded}` : ""}`;
}

export function normalizePancakeProduct(product: Product, currency = "PHP", priceScale = priceMinorUnitScale(currency)): Record<string, unknown> {
  const effectiveScale = priceMinorUnitScale(currency);
  const nested = record(product.product) ? product.product : product;
  const productId = text(product.product_id ?? nested.id ?? product.id);
  const variationId = text(product.variation_id ?? product.variationId ?? (product.product_id ? product.id : null));
  const updatedAt = iso(product.updated_at ?? product.updatedAt ?? nested.updated_at);
  const quantity = number(product.remain_quantity ?? nested.remain_quantity);
  const sourcePrice = product.retail_price ?? product.price ?? nested.retail_price ?? nested.price;
  const sourceSellable = typeof product.sellable === "boolean"
    ? product.sellable
    : typeof product.is_sellable === "boolean"
      ? product.is_sellable
      : typeof product.is_hidden === "boolean" || typeof product.is_locked === "boolean"
        ? product.is_hidden !== true && product.is_locked !== true
        : null;
  const availability = sourceSellable === true ? "available" : sourceSellable === false ? "blocked" : "unknown";
  const images = [
    ...imageRows(product.images),
    ...imageRows(nested.images),
    ...imageRows(product.image),
    ...imageRows(nested.image),
  ].filter((image, index, rows) => rows.findIndex((candidate) => candidate.url === image.url) === index);
  const normalized = { pancakeProductId: productId, pancakeVariationId: variationId, name: text(product.name ?? product.title ?? nested.name) ?? "Unnamed product", sku: text(product.sku ?? nested.sku), barcode: text(product.barcode ?? nested.barcode), rawPrice: text(sourcePrice), price: decimal(sourcePrice, effectiveScale), currency: currency.toUpperCase(), priceMinorUnitScale: effectiveScale, stock: quantity, availability, images, warehouses: Array.isArray(product.variations_warehouses ?? product.warehouses) ? product.variations_warehouses ?? product.warehouses : [], updatedAt, sourceFields: { remain_quantity: product.remain_quantity !== undefined ? "remain_quantity" : null, sellable: sourceSellable !== null ? "sellable" : null }, metadata: product, purchaseMapping: productId && variationId ? "mapped" : "unmapped" };
  return { ...normalized, sourceFields: { ...normalized.sourceFields, quality: evaluatePancakeCatalogPublication(normalized) } };
}

type CatalogPublicationQuality = {
  publishable: boolean;
  issues: string[];
  warnings: string[];
};

function usableImageUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function evaluatePancakeCatalogPublication(product: Record<string, unknown>): CatalogPublicationQuality {
  const issues: string[] = [];
  const warnings: string[] = [];
  const id = text(product.pancakeProductId);
  const variationId = text(product.pancakeVariationId);
  const name = text(product.name);
  const price = text(product.price);
  const availability = text(product.availability);
  const images = Array.isArray(product.images) ? product.images : [];

  if (!id) issues.push("missing_product_id");
  if (!variationId) issues.push("missing_variation_id");
  if (!name || name.toLowerCase() === "unnamed product") issues.push("missing_name");
  if (!price || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(price)) issues.push("missing_or_invalid_price");
  if (!availability || !["available", "unavailable", "blocked"].includes(availability)) issues.push("missing_or_unknown_availability");
  if (!images.some((image) => record(image) && usableImageUrl(image.url))) issues.push("missing_usable_image");
  if (product.purchaseMapping !== "mapped") issues.push("unmapped_purchase");
  if (!productMetadataHasAttributes(product.metadata)) warnings.push("missing_allowlisted_attributes");

  return { publishable: issues.length === 0, issues, warnings };
}

export function previewDto(row: Record<string, unknown>): Record<string, unknown> {
  return { schemaVersion: PANCAKE_CATALOG_PREVIEW_SCHEMA, id: String(row.pancake_product_id), variationId: row.pancake_variation_id ?? null, name: String(row.name ?? ""), sku: row.sku ?? row.barcode ?? null, price: row.price_major ?? null, currency: String(row.currency_code ?? "PHP"), priceMinorUnitScale: Number(row.price_minor_unit_scale ?? 2), stock: row.remain_quantity ?? null, availability: ["unknown", "available", "unavailable", "blocked"].includes(String(row.availability)) ? row.availability : "unknown", images: Array.isArray(row.images) ? row.images : [], warehouses: Array.isArray(row.warehouses) ? row.warehouses : [], updatedAt: row.source_updated_at ?? null, purchaseMapping: ["mapped", "unmapped", "blocked"].includes(String(row.purchase_mapping)) ? row.purchase_mapping : "unmapped" };
}

function org(claims: WorkerAuthClaims): string | null { const value = claims.organization_id ?? claims.org_id; return typeof value === "string" && value.trim() ? value.trim() : null; }
function can(claims: WorkerAuthClaims, permission: string): boolean { const values = Array.isArray(claims.permissions) ? claims.permissions : []; return claims.role === "owner" || claims.role === "admin" || values.some((value) => value === "*" || value === permission); }

export async function handlePancakePreviewRequest(request: Request, database: WorkerDatabaseClient, env: PancakeCatalogEnv): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.CMS_ADMIN_JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  const organizationId = claims ? org(claims) : null;
  if (!organizationId) return json({ error: "unauthorized" }, 401);
  const requestedShopId = new URL(request.url).searchParams.get("shopId")?.trim();
  const configuredShop = configuredPancakeShopId(env);
  if (!configuredShop) return json({ error: "pancake_shop_not_configured" }, 503);
  if (requestedShopId && requestedShopId !== configuredShop) return json({ error: "pancake_shop_not_allowed" }, 403);
  const shopId = configuredShop;
  const binding = await database.query<Record<string, unknown>>("SELECT shop_id, currency_code, reconcile_status, reconcile_completed_at, reconcile_last_fetched_count FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND enabled=true AND ($2::text IS NULL OR shop_id=$2) ORDER BY shop_id LIMIT 1", [organizationId, shopId || null]);
  if (!binding.rows[0]) return json({ error: "pancake_shop_not_configured" }, 404);
  const healthError = pancakeCatalogHealthError(env, binding.rows[0]);
  if (healthError) return json({ error: healthError }, 503);
  const rows = await database.query<Record<string, unknown>>("SELECT v.pancake_product_id,v.pancake_variation_id,v.name,v.sku,v.barcode,v.price_major,v.price_minor_unit_scale,v.currency_code,GREATEST(COALESCE(v.remain_quantity,0)-COALESCE(checkout_holds.reserved_quantity,0),0) AS remain_quantity,v.availability,p.images,p.warehouses,v.source_updated_at,v.purchase_mapping FROM public.pancake_catalog_variation_projection v LEFT JOIN public.pancake_catalog_read_projection p ON p.organization_id=v.organization_id AND p.shop_id=v.shop_id AND p.pancake_product_id=v.pancake_product_id LEFT JOIN LATERAL (SELECT COALESCE(SUM(h.quantity),0) AS reserved_quantity FROM public.checkout_inventory_holds h WHERE h.organization_id=v.organization_id AND h.variant_id=v.pancake_variation_id AND h.status='active' AND h.expires_at>now()) checkout_holds ON true WHERE v.organization_id=$1 AND v.shop_id=$2 AND v.available=true ORDER BY v.updated_at DESC LIMIT 100", [organizationId, binding.rows[0].shop_id]);
  return json({ schemaVersion: PANCAKE_CATALOG_PREVIEW_SCHEMA, shopId: binding.rows[0].shop_id, products: rows.rows.map(previewDto) });
}

function storefrontSlug(name: string, id: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  return `${slug || "product"}-${id.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32)}`;
}

function imageRows(value: unknown): Array<{ url: string; alt?: string }> {
  const items = Array.isArray(value) ? value : value == null ? [] : [value];
  return items.flatMap((item) => {
    if (typeof item === "string" && item.trim()) return [{ url: item.trim() }];
    if (!record(item)) return [];
    const url = text(item.url ?? item.image_url ?? item.src ?? item.path);
    if (!url) return [];
    const alt = text(item.alt ?? item.alt_text ?? item.name);
    return [{ url, ...(alt ? { alt } : {}) }];
  });
}

function productImageRows(images: unknown, metadata: unknown): Array<{ url: string; alt?: string }> {
  const direct = imageRows(images);
  if (direct.length) return direct;
  if (record(metadata)) {
    const nested = record(metadata.product) ? metadata.product.images : undefined;
    const product = record(metadata.product) ? metadata.product : null;
    const candidates = [metadata.images, nested, product?.image, metadata.image, metadata.thumbnail];
    for (const candidate of candidates) {
      const rows = imageRows(candidate);
      if (rows.length) return rows;
    }
  }
  return [];
}

function productMetadataHasAttributes(metadata: unknown): boolean {
  if (!record(metadata)) return false;
  const product = record(metadata.product) ? metadata.product : null;
  return [metadata.attributes, metadata.product_attributes, product?.product_attributes]
    .some((value) => Array.isArray(value) && value.length > 0);
}

function metadataSources(source: unknown): Array<Record<string, unknown>> {
  if (!record(source)) return [];
  const nested = record(source.product) ? source.product : null;
  return nested ? [source, nested] : [source];
}

function metadataTextValue(source: unknown, keys: string[]): string | null {
  for (const row of metadataSources(source)) {
    for (const key of keys) {
      const value = text(row[key]);
      if (value) return value;
    }
  }
  return null;
}

function metadataListValue(source: unknown, keys: string[]): string[] {
  for (const row of metadataSources(source)) {
    for (const key of keys) {
      const raw = row[key];
      const values = Array.isArray(raw)
        ? raw
        : typeof raw === "string"
          ? raw.split(/[,;\n]/u)
          : [];
      const result = [...new Set(values
        .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
        .map((item) => item.trim()))];
      if (result.length) return result;
    }
  }
  return [];
}

function metadataCategories(source: unknown): Array<{ name: string; handle?: string }> {
  for (const row of metadataSources(source)) {
    const raw = row.categories ?? row.category ?? row.category_name ?? row.categoryName;
    const values = Array.isArray(raw) ? raw : raw == null ? [] : [raw];
    const categories = values.flatMap((item) => {
      if (typeof item === "string" && item.trim()) return [{ name: item.trim() }];
      if (!record(item)) return [];
      const name = text(item.name ?? item.title ?? item.category);
      const handle = text(item.handle ?? item.slug);
      return name ? [{ name, ...(handle ? { handle } : {}) }] : [];
    });
    if (categories.length) return categories;
  }
  return [];
}

export async function handlePancakeStorefrontCatalogRequest(request: Request, database: WorkerDatabaseClient, env: PancakeCatalogEnv): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (!organizationId) return json({ error: "pancake_catalog_not_configured" }, 503);
  const url = new URL(request.url);
  const requestedLimit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 100);
  const offset = Math.min(Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0), 100_000);
  const query = url.searchParams.get("q")?.trim() ?? "";
  const productId = url.searchParams.get("id")?.trim() ?? "";
  let names: string[] = [];
  try {
    const parsedNames = JSON.parse(url.searchParams.get("names") ?? "[]");
    names = [...new Set(
      (Array.isArray(parsedNames) ? parsedNames : [])
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value.length <= 160),
    )].slice(0, 50);
  } catch {
    names = [];
  }
  const handles = [...new Set(
    (url.searchParams.get("handles") ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value.length > 0 && value.length <= 160),
  )].slice(0, 8);
  const sort = url.searchParams.get("sort")?.trim() ?? "newest";
  const fresh = url.searchParams.get("fresh") === "1";
  const slugOnly = url.searchParams.get("projection") === "slugs";
  const binding = await database.query<{ shop_id: string; reconcile_status?: string; reconcile_completed_at?: string | null; reconcile_last_fetched_count?: number | null }>("SELECT shop_id,reconcile_status,reconcile_completed_at,reconcile_last_fetched_count FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND enabled=true ORDER BY shop_id LIMIT 1", [organizationId]);
  if (!binding.rows[0]) return json({ error: "pancake_shop_not_configured" }, 404);
  const healthError = pancakeCatalogHealthError(env, binding.rows[0]);
  if (healthError) return json({ error: healthError, reconcileStatus: binding.rows[0].reconcile_status }, 503);
  const values: unknown[] = [organizationId, binding.rows[0].shop_id];
  const filters = ["v.organization_id=$1", "v.shop_id=$2", "v.available=true", "v.purchase_mapping='mapped'"];
  if (query) { values.push(`%${query}%`); filters.push(`(v.name ILIKE $${values.length} OR v.sku ILIKE $${values.length} OR v.barcode ILIKE $${values.length})`); }
  if (productId) { values.push(productId); filters.push(`v.pancake_product_id=$${values.length}`); }
  if (names.length) {
    values.push(names.map((name) => name.toLowerCase()));
    filters.push(`(lower(v.name)=ANY($${values.length}::text[]) OR lower(COALESCE(p.name,v.name))=ANY($${values.length}::text[]))`);
  }
  if (handles.length) {
    const handleFilters = handles.map((handle) => {
      values.push(handle);
      const parameter = values.length;
      return `(lower(v.pancake_product_id)=lower($${parameter}) OR (lower(regexp_replace(COALESCE(p.name,v.name),'[^a-zA-Z0-9]+','-','g')) || '-' || left(lower(regexp_replace(v.pancake_product_id,'[^a-zA-Z0-9]+','-','g')),32))=lower($${parameter}))`;
    });
    filters.push(`(${handleFilters.join(" OR ")})`);
  }
  const metadataFilters: Record<string, string> = { category: "category", brand: "brand", type: "type", finish: "finish", pickupConfig: "pickup_config", bodyWood: "body_wood", condition: "condition", skillLevel: "skill_level", shippingSpeed: "shipping_speed" };
  for (const [queryKey, metadataKey] of Object.entries(metadataFilters)) {
    const filterValue = url.searchParams.get(queryKey)?.trim();
    if (filterValue) {
      values.push(metadataKey, filterValue);
      filters.push(`lower(COALESCE(v.metadata->>$${values.length - 1},p.metadata->>$${values.length - 1},v.metadata->'product'->>$${values.length - 1},p.metadata->'product'->>$${values.length - 1},''))=lower($${values.length})`);
    }
  }
  const tag = url.searchParams.get("tag")?.trim();
  if (tag) {
    values.push(tag);
    filters.push(`EXISTS (SELECT 1 FROM jsonb_array_elements_text((COALESCE(v.metadata->'tags','[]'::jsonb) || COALESCE(v.metadata->'keywords','[]'::jsonb) || COALESCE(v.metadata->'product'->'tags','[]'::jsonb) || COALESCE(v.metadata->'product'->'keywords','[]'::jsonb) || COALESCE(p.metadata->'tags','[]'::jsonb) || COALESCE(p.metadata->'keywords','[]'::jsonb) || COALESCE(p.metadata->'product'->'tags','[]'::jsonb) || COALESCE(p.metadata->'product'->'keywords','[]'::jsonb))) AS tag_value WHERE lower(tag_value)=lower($${values.length}))`);
  }
  const minPriceParam = url.searchParams.get("minPrice");
  const minPrice = minPriceParam === null || minPriceParam.trim() === "" ? null : Number(minPriceParam);
  if (minPrice !== null && Number.isFinite(minPrice) && minPrice >= 0) { values.push(minPrice); filters.push(`COALESCE(v.price_major::numeric,0)>=$${values.length}`); }
  const maxPriceParam = url.searchParams.get("maxPrice");
  const maxPrice = maxPriceParam === null || maxPriceParam.trim() === "" ? null : Number(maxPriceParam);
  if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice >= 0) { values.push(maxPrice); filters.push(`COALESCE(v.price_major::numeric,0)<=$${values.length}`); }

  if (slugOnly) {
    const slugRows = await database.query<Record<string, unknown>>(`WITH eligible AS (
      SELECT v.pancake_product_id,
        COALESCE(p.name,v.name) AS product_name,
        MAX(v.updated_at) AS updated_at
      FROM public.pancake_catalog_variation_projection v
      LEFT JOIN public.pancake_catalog_read_projection p
        ON p.organization_id=v.organization_id
        AND p.shop_id=v.shop_id
        AND p.pancake_product_id=v.pancake_product_id
      WHERE ${filters.join(" AND ")}
      GROUP BY v.pancake_product_id, COALESCE(p.name,v.name)
    ), paged AS (
      SELECT pancake_product_id,product_name,updated_at,COUNT(*) OVER() AS total_count
      FROM eligible
      ORDER BY updated_at DESC NULLS LAST, pancake_product_id
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    )
    SELECT * FROM paged`, [...values, requestedLimit, offset]);
    const products = slugRows.rows.map((row) => {
      const id = String(row.pancake_product_id);
      const title = String(row.product_name ?? "Unnamed product");
      return { id, title, handle: storefrontSlug(title, id) };
    });
    return json({
      products,
      count: Number(slugRows.rows[0]?.total_count ?? 0),
      limit: requestedLimit,
      offset,
    }, 200, { "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL });
  }

  const productOrderBy = sort === "name_asc"
    ? "MIN(name) ASC"
    : sort === "price_asc"
      ? "MIN(price_major::numeric) ASC NULLS LAST"
      : sort === "price_desc"
        ? "MAX(price_major::numeric) DESC NULLS LAST"
        : "MAX(updated_at) DESC NULLS LAST";
  const includeTotalCount = handles.length === 0 && names.length === 0 && url.searchParams.get("includeCount") !== "0";
  // Return the page and its product count in one database round trip. The old
  // implementation ran an identical filtered join again for COUNT(DISTINCT),
  // which doubled the remote database latency for every catalog request.
  const catalogMetadataPromise = url.searchParams.get("includeMetadata") === "1"
    ? storefrontCatalogMetadata(database, env)
    : undefined;
  const [rows, catalogMetadata] = await Promise.all([
    database.query<Record<string, unknown>>(`WITH eligible AS (
    SELECT v.pancake_product_id,v.pancake_variation_id,v.name,v.sku,v.barcode,v.price_major,v.price_minor_unit_scale,v.currency_code,
      v.remain_quantity,v.availability,v.metadata AS variation_metadata,p.images,p.metadata AS product_metadata,v.updated_at,
      v.organization_id
    FROM public.pancake_catalog_variation_projection v
    LEFT JOIN public.pancake_catalog_read_projection p ON p.organization_id=v.organization_id AND p.shop_id=v.shop_id AND p.pancake_product_id=v.pancake_product_id
    WHERE ${filters.join(" AND ")}
  ), product_page AS (
    SELECT pancake_product_id,
      MIN(name) AS product_name,
      MIN(price_major::numeric) AS minimum_price,
      MAX(price_major::numeric) AS maximum_price,
      MAX(updated_at) AS latest_updated_at,
      ROW_NUMBER() OVER (ORDER BY ${productOrderBy}, pancake_product_id) AS product_rank
    FROM eligible
    GROUP BY pancake_product_id
    ORDER BY ${productOrderBy}, pancake_product_id
    LIMIT $${values.length + 1} OFFSET $${values.length + 2}
  ), paged AS (
    SELECT eligible.*, product_page.product_rank
    FROM eligible
    INNER JOIN product_page USING (pancake_product_id)
  ), paged_with_inventory AS (
    SELECT paged.*, GREATEST(COALESCE(paged.remain_quantity,0)-COALESCE(checkout_holds.reserved_quantity,0),0) AS computed_remain_quantity
    FROM paged
    LEFT JOIN LATERAL (SELECT COALESCE(SUM(h.quantity),0) AS reserved_quantity FROM public.checkout_inventory_holds h WHERE h.organization_id=paged.organization_id AND h.variant_id=paged.pancake_variation_id AND h.status='active' AND h.expires_at>now()) checkout_holds ON true
  )
  SELECT paged_with_inventory.*${includeTotalCount ? ",(SELECT COUNT(DISTINCT pancake_product_id)::text FROM eligible) AS total_count" : ""}
  FROM paged_with_inventory
  ORDER BY product_rank, updated_at DESC NULLS LAST, pancake_variation_id`, [...values, requestedLimit, offset]),
    catalogMetadataPromise ?? Promise.resolve(undefined),
  ]);
  const freshImages = new Map<string, Array<{ url: string; alt?: string }>>();
  if (fresh) {
    try {
      const sourceProducts = await createPancakeCatalogClient(env).listProducts(binding.rows[0].shop_id, { limit: 100 });
      for (const sourceProduct of sourceProducts) {
        const normalized = normalizePancakeProduct(sourceProduct, env.PANCAKE_POS_CURRENCY ?? "PHP");
        if (typeof normalized.pancakeProductId === "string") freshImages.set(normalized.pancakeProductId, imageRows(normalized.images));
      }
    } catch {
      // Keep the published projection available if POS is temporarily unavailable.
    }
  }
  const products = new Map<string, Record<string, unknown>>();
  const productsWithoutSourceImages = new Set<string>();
  for (const row of rows.rows) {
    const id = String(row.pancake_product_id);
    const images = freshImages.get(id) ?? productImageRows(row.images, row.product_metadata);
    if (images.length === 0) productsWithoutSourceImages.add(id);
    const displayImages = images.length > 0
      ? images
      : [{ url: APPROVED_PRODUCT_IMAGE_FALLBACK, alt: "Universal Music Store" }];
    const productMetadata = record(row.product_metadata) ? row.product_metadata : {};
    const categories = metadataCategories(productMetadata);
    const current = products.get(id) ?? { id, title: String(row.name ?? "Unnamed product"), handle: storefrontSlug(String(row.name ?? "product"), id), subtitle: null, description: metadataTextValue(productMetadata, ["description", "product_description", "details", "note", "note_product"]), thumbnail: displayImages[0]?.url ?? null, status: "published", metadata: productMetadata, ...(categories.length ? { categories } : {}), images: displayImages, variants: [] };
    (current.variants as unknown[]).push({ id: String(row.pancake_variation_id), product_id: id, sku: row.sku ?? row.barcode ?? null, title: String(row.name ?? current.title), prices: [{ amount: row.price_major ?? null, currency_code: String(row.currency_code ?? "PHP"), price_minor_unit_scale: Number(row.price_minor_unit_scale ?? 2) }], inventory_quantity: number(row.computed_remain_quantity ?? row.remain_quantity), available: row.availability === "available", metadata: record(row.variation_metadata) ? row.variation_metadata : {} });
    products.set(id, current);
  }
  const allProducts = [...products.values()];
  const visibleProducts = allProducts.slice(0, requestedLimit);
  return json({
    products: visibleProducts,
    count: includeTotalCount
      ? Number(rows.rows[0]?.total_count ?? 0)
      : allProducts.length,
    limit: requestedLimit,
    offset,
    ...(catalogMetadata ? { catalogMetadata } : {}),
    quality: {
      productsReturned: visibleProducts.length,
      productsWithoutImages: visibleProducts.filter((product) => productsWithoutSourceImages.has(String(product.id))).length,
      productsWithoutAttributes: visibleProducts.filter((product) => !productMetadataHasAttributes(product.metadata)).length,
      productsWithoutMappedVariants: visibleProducts.filter((product) => !Array.isArray(product.variants) || product.variants.length === 0).length,
    },
  }, 200, fresh ? {} : { "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL });
}

export async function handlePancakeStorefrontProductRequest(request: Request, database: WorkerDatabaseClient, env: PancakeCatalogEnv, handle: string): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (!organizationId) return json({ error: "pancake_catalog_not_configured" }, 503);
  const binding = await database.query<{ shop_id: string; reconcile_status?: string; reconcile_completed_at?: string | null; reconcile_last_fetched_count?: number | null }>("SELECT shop_id,reconcile_status,reconcile_completed_at,reconcile_last_fetched_count FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND enabled=true ORDER BY shop_id LIMIT 1", [organizationId]);
  if (!binding.rows[0]) return json({ error: "pancake_shop_not_configured" }, 404);
  const healthError = pancakeCatalogHealthError(env, binding.rows[0]);
  if (healthError) return json({ error: healthError, reconcileStatus: binding.rows[0].reconcile_status }, 503);
  const normalizedHandle = decodeURIComponent(handle).trim().toLowerCase();
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  const productId = normalizedHandle;
  const rows = await database.query<Record<string, unknown>>(`SELECT v.pancake_product_id,v.pancake_variation_id,v.name,v.sku,v.barcode,v.price_major,v.price_minor_unit_scale,v.currency_code,GREATEST(COALESCE(v.remain_quantity,0)-COALESCE(checkout_holds.reserved_quantity,0),0) AS remain_quantity,v.availability,v.metadata AS variation_metadata,p.images,p.metadata AS product_metadata FROM public.pancake_catalog_variation_projection v LEFT JOIN public.pancake_catalog_read_projection p ON p.organization_id=v.organization_id AND p.shop_id=v.shop_id AND p.pancake_product_id=v.pancake_product_id LEFT JOIN LATERAL (SELECT COALESCE(SUM(h.quantity),0) AS reserved_quantity FROM public.checkout_inventory_holds h WHERE h.organization_id=v.organization_id AND h.variant_id=v.pancake_variation_id AND h.status='active' AND h.expires_at>now()) checkout_holds ON true WHERE v.organization_id=$1 AND v.shop_id=$2 AND v.available=true AND v.purchase_mapping='mapped' AND (lower(v.pancake_product_id)=lower($3) OR lower(regexp_replace(COALESCE(p.name,v.name),'[^a-zA-Z0-9]+','-','g')) || '-' || left(lower(regexp_replace(v.pancake_product_id,'[^a-zA-Z0-9]+','-','g')),32)=lower($4)) ORDER BY v.updated_at DESC`, [organizationId, binding.rows[0].shop_id, productId, normalizedHandle]);
  if (!rows.rows.length) return json({ error: "product_not_found" }, 404);
  const first = rows.rows[0];
  const id = String(first.pancake_product_id);
  const title = String(first.name ?? "Unnamed product");
  let images = productImageRows(first.images, first.product_metadata);
  if (fresh) {
    try {
      const sourceProduct = await createPancakeCatalogClient(env).getProduct(binding.rows[0].shop_id, id);
      images = imageRows(normalizePancakeProduct(sourceProduct, String(first.currency_code ?? env.PANCAKE_POS_CURRENCY ?? "PHP")).images);
    } catch {
      // Keep the published projection available when the POS is temporarily unavailable.
    }
  }
  const product = {
    id,
    title,
    handle: storefrontSlug(title, id),
    subtitle: null,
    description: metadataTextValue(first.product_metadata, ["description", "product_description", "details", "note", "note_product"]),
    thumbnail: images[0]?.url ?? null,
    status: "published",
    metadata: record(first.product_metadata) ? first.product_metadata : {},
    ...(metadataCategories(first.product_metadata).length ? { categories: metadataCategories(first.product_metadata) } : {}),
    images,
    variants: rows.rows.map((row) => ({
      id: String(row.pancake_variation_id), product_id: id, sku: row.sku ?? row.barcode ?? null,
      title: String(row.name ?? title),
      prices: [{ amount: row.price_major ?? null, currency_code: String(row.currency_code ?? "PHP"), price_minor_unit_scale: Number(row.price_minor_unit_scale ?? 2) }],
      inventory_quantity: row.remain_quantity ?? null, available: row.availability === "available",
      metadata: record(row.variation_metadata) ? row.variation_metadata : {},
    })),
  };
  return json({ product });
}

async function storefrontProjectionRows(database: WorkerDatabaseClient, env: PancakeCatalogEnv): Promise<Array<Record<string, unknown>>> {
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (!organizationId) return [];
  const binding = await database.query<{ shop_id: string; reconcile_status?: string; reconcile_completed_at?: string | null; reconcile_last_fetched_count?: number | null }>("SELECT shop_id,reconcile_status,reconcile_completed_at,reconcile_last_fetched_count FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND enabled=true ORDER BY shop_id LIMIT 1", [organizationId]);
  if (!binding.rows[0]) return [];
  if (pancakeCatalogHealthError(env, binding.rows[0])) return [];
  const rows = await database.query<Record<string, unknown>>("SELECT v.pancake_product_id,v.name,v.metadata AS variation_metadata,p.metadata AS product_metadata FROM public.pancake_catalog_variation_projection v LEFT JOIN public.pancake_catalog_read_projection p ON p.organization_id=v.organization_id AND p.shop_id=v.shop_id AND p.pancake_product_id=v.pancake_product_id WHERE v.organization_id=$1 AND v.shop_id=$2 AND v.available=true AND v.purchase_mapping='mapped' ORDER BY v.updated_at DESC LIMIT 10000", [organizationId, binding.rows[0].shop_id]);
  return rows.rows;
}

type StorefrontCatalogMetadata = {
  categories: Array<{ id: string; handle: string; category: string; count: number; parentId: null }>;
  facets: Record<string, string[]>;
  quality: { rawProducts: number; mappedProducts: number; facetValuesSeen: number; invalidFacetValues: number };
};

type CatalogMetadataCacheEntry = {
  expiresAt: number;
  value: StorefrontCatalogMetadata;
};

const catalogMetadataCache = new Map<string, CatalogMetadataCacheEntry>();
const catalogMetadataInFlight = new Map<string, Promise<StorefrontCatalogMetadata>>();

function metadataText(row: Record<string, unknown>, keys: string[]): string | null {
  for (const source of [row.variation_metadata, row.product_metadata]) {
    for (const metadata of metadataSources(source)) {
      for (const key of keys) {
        const value = text(metadata[key]);
        if (value) return value;
      }
    }
  }
  return null;
}

function catalogBrand(row: Record<string, unknown>): string | null {
  const name = String(row.name ?? row.product_name ?? row.variation_name ?? "");
  return metadataText(row, ["brand", "brand_name", "brandName"]) ??
    (/^v[- ]/i.test(name) ? "Venus" : /^d[- ]/i.test(name) ? "Davis" : null);
}

async function computeStorefrontCatalogMetadata(database: WorkerDatabaseClient, env: PancakeCatalogEnv): Promise<StorefrontCatalogMetadata> {
  const rows = await storefrontProjectionRows(database, env);
  const categories = new Map<string, { id: string; handle: string; category: string; count: number; parentId: null }>();
  const facets: Record<string, string[]> = { types: [], finishes: [], brands: [], tags: [], pickupConfigs: [], bodyWoods: [], conditions: [], skillLevels: [], shippingSpeeds: [] };
  const fields: Record<string, string[]> = { types: ["type", "model"], finishes: ["finish", "color", "colour"], brands: ["brand", "brand_name", "brandName"], tags: ["tags", "keywords", "product_tags", "keyword"], pickupConfigs: ["pickup_config", "pickupConfig", "pickup"], bodyWoods: ["body_wood", "bodyWood", "wood"], conditions: ["condition"], skillLevels: ["skill_level", "skillLevel", "playing_level"], shippingSpeeds: ["shipping_speed", "shippingSpeed", "shipping"] };
  for (const row of rows) {
    const category = metadataText(row, ["category", "category_name", "categoryName"]);
    if (category) {
      const handle = category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const current = categories.get(handle) ?? { id: handle, handle, category, count: 0, parentId: null };
      current.count += 1;
      categories.set(handle, current);
    }
    for (const [facet, keys] of Object.entries(fields)) {
      const values = facet === "tags"
        ? metadataListValue(row.product_metadata, keys)
        : [(facet === "brands" ? catalogBrand(row) : metadataText(row, keys)) ?? ""];
      for (const value of values.map((item) => item.replace(/\s+/gu, " ").trim())) {
        if (value && value.length <= 80 && !["n/a", "na", "none", "null", "unknown", "-", "—"].includes(value.toLowerCase()) && !facets[facet].includes(value)) facets[facet].push(value);
      }
    }
  }
  for (const brand of ["Venus", "Davis"]) if (!facets.brands.includes(brand)) facets.brands.push(brand);
  const mappedProducts = new Set(rows.map((row) => String(row.pancake_product_id))).size;
  return {
    categories: [...categories.values()],
    facets,
    quality: {
      rawProducts: mappedProducts,
      mappedProducts,
      facetValuesSeen: Object.values(facets).reduce((sum, values) => sum + values.length, 0),
      invalidFacetValues: 0,
    },
  };
}

async function storefrontCatalogMetadata(database: WorkerDatabaseClient, env: PancakeCatalogEnv): Promise<StorefrontCatalogMetadata> {
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (!organizationId) {
    return {
      categories: [],
      facets: {},
      quality: { rawProducts: 0, mappedProducts: 0, facetValuesSeen: 0, invalidFacetValues: 0 },
    };
  }
  const now = Date.now();
  const cached = catalogMetadataCache.get(organizationId);
  if (cached && cached.expiresAt > now) return cached.value;
  const inFlight = catalogMetadataInFlight.get(organizationId);
  if (inFlight) return inFlight;
  const request = computeStorefrontCatalogMetadata(database, env).then((value) => {
    catalogMetadataCache.set(organizationId, {
      expiresAt: Date.now() + CATALOG_METADATA_CACHE_TTL_MS,
      value,
    });
    return value;
  }).finally(() => {
    if (catalogMetadataInFlight.get(organizationId) === request) {
      catalogMetadataInFlight.delete(organizationId);
    }
  });
  catalogMetadataInFlight.set(organizationId, request);
  return request;
}

export async function handlePancakeStorefrontCategoriesRequest(request: Request, database: WorkerDatabaseClient, env: PancakeCatalogEnv): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const metadata = await storefrontCatalogMetadata(database, env);
  return json({ categories: metadata.categories }, 200, { "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL });
}

export async function handlePancakeStorefrontFacetsRequest(request: Request, database: WorkerDatabaseClient, env: PancakeCatalogEnv): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const metadata = await storefrontCatalogMetadata(database, env);
  return json({ facets: metadata.facets, quality: metadata.quality }, 200, { "Cache-Control": PUBLIC_CATALOG_CACHE_CONTROL });
}

function canonical(value: unknown): string { if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`; if (record(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`; return JSON.stringify(value); }
async function digest(value: string): Promise<string> { const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)); return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join(""); }
function webhookFields(body: Record<string, unknown>): { eventType: string; eventId: string | null; productId: string; updatedAt: string | null } | null {
  const data = record(body.data) ? body.data : record(body.product) ? body.product : body;
  const product = record(data.product) ? data.product : data;
  const productId = text(product.product_id ?? product.id ?? body.product_id);
  const eventType = text(body.event_type ?? body.type ?? body.event ?? body.action);
  const normalizedEventType = eventType?.toLowerCase().replace(/_/g, ".") ?? null;
  if (!productId || !normalizedEventType || ![
    "product.created",
    "product.updated",
    "product.deleted",
    "product",
    "product.image.updated",
    "product.images.updated",
    "product.image.reordered",
    "product.images.reordered",
    "product.reordered",
    "inventory.updated",
    "inventory",
  ].includes(normalizedEventType)) return null;
  return { eventType: normalizedEventType, eventId: text(body.event_id ?? body.id), productId, updatedAt: iso(product.updated_at ?? body.updated_at) };
}

export async function handlePancakeCatalogWebhook(request: Request, database: WorkerDatabaseClient, shopId: string, queue?: WorkerQueue): Promise<Response> {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const raw = await request.text(); if (new TextEncoder().encode(raw).byteLength > PANCAKE_CATALOG_BODY_LIMIT) return json({ error: "webhook_body_too_large" }, 413);
  let body: unknown; try { body = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  if (!record(body)) return json({ error: "invalid_webhook_payload" }, 400);
  const fields = webhookFields(body); if (!fields) return json({ error: "unsupported_webhook_payload" }, 400);
  const binding = await database.query<{ organization_id: string; shop_id: string; id: string }>("SELECT organization_id,shop_id,id::text FROM public.pancake_catalog_shop_bindings WHERE shop_id=$1 AND enabled=true LIMIT 2", [shopId]);
  if (binding.rows.length !== 1) return json({ error: "pancake_shop_binding_not_found" }, 404);
  const payloadDigest = await digest(raw); const dedupeKey = fields.eventId ?? await digest(canonical({ productId: fields.productId, updatedAt: fields.updatedAt, eventType: fields.eventType }));
  const inserted = await database.query<{ id: string }>(`INSERT INTO public.pancake_catalog_event_inbox (organization_id,shop_id,binding_id,dedupe_key,event_type,source_event_id,source_product_id,source_updated_at,payload_digest,payload) VALUES ($1,$2,$3::uuid,$4,$5,$6,$7,$8,$9,$10::jsonb) ON CONFLICT (organization_id,shop_id,dedupe_key) DO NOTHING RETURNING id::text`, [binding.rows[0].organization_id, shopId, binding.rows[0].id, dedupeKey, fields.eventType, fields.eventId, fields.productId, fields.updatedAt, payloadDigest, raw]);
  if (inserted.rows[0] && queue) await queue.send(createCommerceJob("pancake-catalog-event.v1", { inboxId: inserted.rows[0].id, organizationId: binding.rows[0].organization_id, shopId, sourceEventId: fields.eventId ?? undefined, sourceProductId: fields.productId, sourceUpdatedAt: fields.updatedAt ?? undefined, eventType: fields.eventType, payloadDigest }));
  return json({ accepted: true, duplicate: !inserted.rows[0] }, 202);
}

function pancakeEventJob(job: CommerceJob): { inboxId?: string; organizationId: string; shopId: string; productId: string; eventType?: string; sourceUpdatedAt?: string } {
  if (job.name !== "pancake-catalog-event.v1") throw new Error("unsupported_pancake_job"); const p = job.payload; const organizationId = text(p.organizationId); const shopId = text(p.shopId); const productId = text(p.sourceProductId); if (!organizationId || !shopId || !productId) throw new Error("invalid_pancake_event_job"); return { inboxId: text(p.inboxId) ?? undefined, organizationId, shopId, productId, eventType: text(p.eventType) ?? undefined, sourceUpdatedAt: text(p.sourceUpdatedAt) ?? undefined };
}

function pancakeReconcileJob(job: CommerceJob): { organizationId: string; shopId: string; limit: number; updatedSince?: string } {
  if (job.name !== "pancake-catalog-reconcile.v1") throw new Error("unsupported_pancake_reconcile_job");
  const organizationId = text(job.payload.organizationId);
  const shopId = text(job.payload.shopId);
  const rawLimit = number(job.payload.limit);
  const limit = rawLimit == null ? 100 : Math.min(Math.max(Math.trunc(rawLimit), 1), 100);
  if (!organizationId || !shopId) throw new Error("invalid_pancake_reconcile_job");
  return { organizationId, shopId, limit, updatedSince: text(job.payload.updatedSince) ?? undefined };
}

async function applyNormalizedProducts(
  database: WorkerDatabaseClient,
  organizationId: string,
  shopId: string,
  bindingId: string,
  normalizedRows: Record<string, unknown>[],
): Promise<void> {
  if (normalizedRows.length === 0) return;
  // Pancake's variations endpoint can return one row per variation. Product
  // projection keys are product-scoped, so keep one deterministic row for
  // that table while retaining every distinct variation for the variation
  // projection. Without this split PostgreSQL rejects a single INSERT that
  // tries to update the same ON CONFLICT row twice.
  const productRows = [...new Map(normalizedRows
    .filter((normalized) => normalized.pancakeProductId)
    .map((normalized) => [String(normalized.pancakeProductId), normalized])).values()];
  const variationRows = [...new Map(normalizedRows
    .filter((normalized) => normalized.pancakeProductId && normalized.pancakeVariationId)
    .map((normalized) => [String(normalized.pancakeVariationId), normalized])).values()];
  const productValues: unknown[] = [];
  const variationValues: unknown[] = [];
  for (const normalized of productRows) {
    const quality = evaluatePancakeCatalogPublication(normalized);
    productValues.push(organizationId, shopId, bindingId, normalized.pancakeProductId, normalized.name, normalized.sku, normalized.barcode, normalized.rawPrice, normalized.price, normalized.priceMinorUnitScale, normalized.currency, normalized.stock, normalized.availability, JSON.stringify(normalized.images), JSON.stringify(normalized.warehouses), normalized.updatedAt, JSON.stringify(normalized.sourceFields), JSON.stringify(normalized.metadata), normalized.purchaseMapping, quality.publishable);
  }
  for (const normalized of variationRows) {
    const quality = evaluatePancakeCatalogPublication(normalized);
    variationValues.push(organizationId, shopId, bindingId, normalized.pancakeProductId, normalized.pancakeVariationId, normalized.name, normalized.sku, normalized.barcode, normalized.rawPrice, normalized.price, normalized.priceMinorUnitScale, normalized.currency, normalized.stock, normalized.availability, normalized.updatedAt, JSON.stringify(normalized.metadata), normalized.purchaseMapping, quality.publishable);
  }
  // Keep one statement per projection table per POS page. This preserves the
  // monotonic source timestamp predicates while avoiding hundreds of sequential
  // round trips inside one transaction.
  const productValuesSql = productRows.map((_, index) => {
    const start = index * 20;
    const values = Array.from({ length: 20 }, (_, column) => `$${start + column + 1}`);
    values[2] += "::uuid";
    values[13] += "::jsonb";
    values[14] += "::jsonb";
    values[16] += "::jsonb";
    values[17] += "::jsonb";
    return `(${values.join(",")})`;
  }).join(",");
  if (productValues.length > 0) {
    await database.query(`INSERT INTO public.pancake_catalog_read_projection (organization_id,shop_id,binding_id,pancake_product_id,name,sku,barcode,raw_price,price_major,price_minor_unit_scale,currency_code,remain_quantity,availability,images,warehouses,source_updated_at,source_fields,metadata,purchase_mapping,available) VALUES ${productValuesSql} ON CONFLICT (organization_id,shop_id,pancake_product_id) DO UPDATE SET name=EXCLUDED.name,sku=EXCLUDED.sku,barcode=EXCLUDED.barcode,raw_price=EXCLUDED.raw_price,price_major=EXCLUDED.price_major,price_minor_unit_scale=EXCLUDED.price_minor_unit_scale,currency_code=EXCLUDED.currency_code,remain_quantity=EXCLUDED.remain_quantity,availability=EXCLUDED.availability,images=EXCLUDED.images,warehouses=EXCLUDED.warehouses,source_updated_at=EXCLUDED.source_updated_at,source_fields=EXCLUDED.source_fields,metadata=EXCLUDED.metadata,purchase_mapping=EXCLUDED.purchase_mapping,available=EXCLUDED.available,updated_at=now() WHERE public.pancake_catalog_read_projection.source_updated_at IS NULL OR (EXCLUDED.source_updated_at IS NOT NULL AND EXCLUDED.source_updated_at >= public.pancake_catalog_read_projection.source_updated_at)`, productValues);
    // A reconnect may select a new active binding after older projection rows
    // already exist. Reassign ownership separately so stale source timestamps
    // cannot prevent the row from becoming visible under the active binding.
    await database.query(
      "UPDATE public.pancake_catalog_read_projection SET binding_id=$3::uuid,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND pancake_product_id=ANY($4::text[]) AND binding_id IS DISTINCT FROM $3::uuid",
      [organizationId, shopId, bindingId, productRows.map((row) => String(row.pancakeProductId))],
    );
  }
  if (variationValues.length > 0) {
    const variationRowsSql = variationRows.map((_, index) => {
      const start = index * 18;
      const values = Array.from({ length: 18 }, (_, column) => `$${start + column + 1}`);
      values[2] += "::uuid";
      values[15] += "::jsonb";
      return `(${values.join(",")})`;
    }).join(",");
    await database.query(`INSERT INTO public.pancake_catalog_variation_projection (organization_id,shop_id,binding_id,pancake_product_id,pancake_variation_id,name,sku,barcode,raw_price,price_major,price_minor_unit_scale,currency_code,remain_quantity,availability,source_updated_at,metadata,purchase_mapping,available) VALUES ${variationRowsSql} ON CONFLICT (organization_id,shop_id,pancake_variation_id) DO UPDATE SET pancake_product_id=EXCLUDED.pancake_product_id,name=EXCLUDED.name,sku=EXCLUDED.sku,barcode=EXCLUDED.barcode,raw_price=EXCLUDED.raw_price,price_major=EXCLUDED.price_major,price_minor_unit_scale=EXCLUDED.price_minor_unit_scale,currency_code=EXCLUDED.currency_code,remain_quantity=EXCLUDED.remain_quantity,availability=EXCLUDED.availability,source_updated_at=EXCLUDED.source_updated_at,metadata=EXCLUDED.metadata,purchase_mapping=EXCLUDED.purchase_mapping,available=EXCLUDED.available,updated_at=now() WHERE public.pancake_catalog_variation_projection.source_updated_at IS NULL OR (EXCLUDED.source_updated_at IS NOT NULL AND EXCLUDED.source_updated_at >= public.pancake_catalog_variation_projection.source_updated_at)`, variationValues);
    await database.query(
      "UPDATE public.pancake_catalog_variation_projection SET binding_id=$3::uuid,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND pancake_variation_id=ANY($4::text[]) AND binding_id IS DISTINCT FROM $3::uuid",
      [organizationId, shopId, bindingId, variationRows.map((row) => String(row.pancakeVariationId))],
    );
  }
}

async function applyNormalizedProduct(
  database: WorkerDatabaseClient,
  organizationId: string,
  shopId: string,
  bindingId: string,
  normalized: Record<string, unknown>,
): Promise<void> {
  await applyNormalizedProducts(database, organizationId, shopId, bindingId, [normalized]);
}

export async function processPancakeCatalogReconcile(env: PancakeCatalogEnv, database: WorkerDatabaseClient, job: CommerceJob): Promise<{ fetched: number; applied: number }> {
  const payload = pancakeReconcileJob(job);
  const binding = await database.query<{ currency_code: string; id: string; reconcile_cursor: string | null; reconcile_updated_since: string | null }>("SELECT currency_code,id::text,reconcile_cursor,reconcile_updated_since FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND shop_id=$2 AND enabled=true", [payload.organizationId, payload.shopId]);
  if (!binding.rows[0]) throw new Error("pancake_shop_binding_not_configured");
  const state = binding.rows[0];
  const page = Math.max(1, Number.parseInt(state.reconcile_cursor ?? "1", 10) || 1);
  const updatedSince = payload.updatedSince ?? state.reconcile_updated_since ?? undefined;
  const fullReconcileStart = !updatedSince && page === 1;
  if (fullReconcileStart) {
    await database.query("UPDATE public.pancake_catalog_shop_bindings SET reconcile_started_at=now(),reconcile_requested_from=now(),reconcile_status='running',reconcile_last_error=NULL,updated_at=now() WHERE id=$1 AND organization_id=$2", [state.id, payload.organizationId]);
  }
  const pageResult = await createPancakeCatalogClient(env).listProductsPage(payload.shopId, { limit: payload.limit, updatedSince, page });
  const products = pageResult.products;
  let applied = 0;
  try {
    await withWorkerTransaction(database, async (tx) => {
      const normalized = products.slice(0, payload.limit).map((product) => normalizePancakeProduct(product, state.currency_code));
      await applyNormalizedProducts(tx, payload.organizationId, payload.shopId, state.id, normalized);
      applied = normalized.length;
      const complete = pageResult.page >= pageResult.totalPages;
      if (complete && !updatedSince) {
        await tx.query("UPDATE public.pancake_catalog_read_projection SET available=false,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND binding_id=$3::uuid AND available=true AND updated_at < (SELECT reconcile_started_at FROM public.pancake_catalog_shop_bindings WHERE id=$3::uuid)", [payload.organizationId, payload.shopId, state.id]);
        await tx.query("UPDATE public.pancake_catalog_variation_projection SET available=false,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND binding_id=$3::uuid AND available=true AND updated_at < (SELECT reconcile_started_at FROM public.pancake_catalog_shop_bindings WHERE id=$3::uuid)", [payload.organizationId, payload.shopId, state.id]);
      }
      await tx.query("UPDATE public.pancake_catalog_shop_bindings SET reconcile_status=$1,reconcile_cursor=$2,reconcile_updated_since=$3,reconcile_completed_at=CASE WHEN $4 THEN now() ELSE reconcile_completed_at END,reconcile_fetched_count=reconcile_fetched_count+$5,reconcile_applied_count=reconcile_applied_count+$6,reconcile_skipped_count=reconcile_skipped_count+$7,reconcile_last_fetched_count=CASE WHEN $4 THEN $5 ELSE reconcile_last_fetched_count END,reconcile_last_applied_count=CASE WHEN $4 THEN $6 ELSE reconcile_last_applied_count END,updated_at=now() WHERE id=$8 AND organization_id=$9", [complete ? "completed" : "running", complete ? null : String(pageResult.page + 1), updatedSince ?? null, complete, products.length, applied, Math.max(0, products.length - applied), state.id, payload.organizationId]);
    });
    if (pageResult.page < pageResult.totalPages && env.COMMERCE_QUEUE) {
      await env.COMMERCE_QUEUE.send(createCommerceJob("pancake-catalog-reconcile.v1", {
        organizationId: payload.organizationId,
        shopId: payload.shopId,
        limit: payload.limit,
        updatedSince,
      }));
    }
  } catch (error) {
    await database.query("UPDATE public.pancake_catalog_shop_bindings SET reconcile_status='failed',reconcile_error_count=reconcile_error_count+1,reconcile_last_error=$1,updated_at=now() WHERE id=$2 AND organization_id=$3", [error instanceof PancakeApiError ? error.code : "pancake_reconciliation_failed", state.id, payload.organizationId]);
    throw error;
  }
  return { fetched: Math.min(products.length, payload.limit), applied };
}

export async function processPancakeCatalogEvent(env: PancakeCatalogEnv, database: WorkerDatabaseClient, job: CommerceJob): Promise<void> {
  const payload = pancakeEventJob(job); const claimed = await database.query<{ id: string }>(payload.inboxId ? `UPDATE public.pancake_catalog_event_inbox SET status='processing',lease_owner=$2,lease_until=now()+interval '2 minutes',attempts=attempts+1,updated_at=now() WHERE id=$1 AND organization_id=$3 AND shop_id=$4 AND status IN ('pending','queued') AND (lease_until IS NULL OR lease_until < now()) AND attempts < 8 RETURNING id` : `UPDATE public.pancake_catalog_event_inbox SET status='processing',lease_owner=$4,lease_until=now()+interval '2 minutes',attempts=attempts+1,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND source_product_id=$3 AND status IN ('pending','queued') AND (lease_until IS NULL OR lease_until < now()) AND attempts < 8 RETURNING id`, payload.inboxId ? [payload.inboxId, job.id, payload.organizationId, payload.shopId] : [payload.organizationId, payload.shopId, payload.productId, job.id]);
  if (!claimed.rows[0]) return;
  try {
    const binding = await database.query<{ currency_code: string; id: string }>("SELECT currency_code,id::text FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND shop_id=$2 AND enabled=true", [payload.organizationId, payload.shopId]);
    if (!binding.rows[0]) throw new Error("pancake_shop_binding_not_configured");
    await withWorkerTransaction(database, async (tx) => {
      if (payload.eventType === "product.deleted") {
        // A deleted provider object cannot be fetched. Retire its projection
        // directly, but keep the same monotonic timestamp rule as upserts so a
        // delayed delete cannot hide a newer product update.
        const deletionValues = [payload.organizationId, payload.shopId, payload.productId, payload.sourceUpdatedAt ?? null];
        await tx.query("UPDATE public.pancake_catalog_read_projection SET available=false,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND pancake_product_id=$3 AND (source_updated_at IS NULL OR ($4::timestamptz IS NOT NULL AND source_updated_at <= $4::timestamptz))", deletionValues);
        await tx.query("UPDATE public.pancake_catalog_variation_projection SET available=false,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND pancake_product_id=$3 AND (source_updated_at IS NULL OR ($4::timestamptz IS NOT NULL AND source_updated_at <= $4::timestamptz))", deletionValues);
      } else {
        const client = createPancakeCatalogClient(env);
        const product = await client.getProduct(payload.shopId, payload.productId);
        const normalized = normalizePancakeProduct(product, binding.rows[0].currency_code ?? env.PANCAKE_POS_CURRENCY ?? "PHP", Number(env.PANCAKE_POS_PRICE_SCALE ?? 2));
        await applyNormalizedProduct(tx, payload.organizationId, payload.shopId, binding.rows[0].id, normalized);
      }
      await tx.query("UPDATE public.pancake_catalog_event_inbox SET status='done',lease_owner=NULL,lease_until=NULL,last_error=NULL,updated_at=now() WHERE id=$1", [claimed.rows[0].id]);
    });
  } catch (error) { await database.query("UPDATE public.pancake_catalog_event_inbox SET status=CASE WHEN attempts >= 8 THEN 'failed' ELSE 'queued' END,lease_owner=NULL,lease_until=NULL,last_error=$2,updated_at=now() WHERE id=$1", [claimed.rows[0].id, error instanceof PancakeApiError ? error.code : "pancake_catalog_processing_failed"]); throw error; }
}

export async function sweepPancakeCatalogInbox(database: WorkerDatabaseClient, queue: WorkerQueue): Promise<{ claimed: number; enqueued: number }> {
  const rows = await database.query<{ id: string; organization_id: string; shop_id: string; source_event_id: string | null; source_product_id: string; source_updated_at: string | null; event_type: string; payload_digest: string }>(`UPDATE public.pancake_catalog_event_inbox SET status='queued',lease_owner=$1,lease_until=now()+interval '2 minutes',updated_at=now() WHERE id IN (SELECT id FROM public.pancake_catalog_event_inbox WHERE status IN ('pending','queued') AND (lease_until IS NULL OR lease_until < now()) AND attempts < 8 ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 50) RETURNING id,organization_id,shop_id,source_event_id,source_product_id,source_updated_at,event_type,payload_digest`, [crypto.randomUUID()]);
  let enqueued = 0;
  for (const row of rows.rows) {
try { await queue.send(createCommerceJob("pancake-catalog-event.v1", { inboxId: row.id, organizationId: row.organization_id, shopId: row.shop_id, sourceEventId: row.source_event_id ?? undefined, sourceProductId: row.source_product_id, sourceUpdatedAt: row.source_updated_at ?? undefined, eventType: row.event_type, payloadDigest: row.payload_digest })); enqueued += 1; }
    catch { await database.query("UPDATE public.pancake_catalog_event_inbox SET status='pending',lease_owner=NULL,lease_until=NULL,last_error='queue_send_failed',updated_at=now() WHERE id=$1 AND status='queued'", [row.id]); }
  }
  return { claimed: rows.rows.length, enqueued };
}

export async function handlePancakeAdminReconcile(request: Request, database: WorkerDatabaseClient, env: PancakeCatalogEnv, shopId: string): Promise<Response> {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.CMS_ADMIN_JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  if (!claims) return json({ error: "unauthorized" }, 401);
  if (!can(claims, "integrations:pancake:reconcile")) return json({ error: "forbidden" }, 403);
  const organizationId = org(claims); if (!organizationId) return json({ error: "organization_claim_required" }, 403);
  const parsed = await request.json().catch(() => ({})); const body = record(parsed) ? parsed : {};
  const limit = typeof body.limit === "number" && Number.isInteger(body.limit) && body.limit >= 1 && body.limit <= 100 ? body.limit : 100;
  const reset = body.reset === true;
  const binding = await database.query<{ currency_code: string; id: string; reconcile_cursor: string | null; reconcile_updated_since: string | null; reconcile_status: string }>("SELECT id::text,currency_code,reconcile_cursor,reconcile_updated_since,reconcile_status FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND shop_id=$2 AND enabled=true", [organizationId, shopId]);
  if (!binding.rows[0]) return json({ error: "pancake_shop_binding_not_configured" }, 404);
  const state = binding.rows[0]; const page = reset ? 1 : Math.max(1, Number.parseInt(state.reconcile_cursor ?? "1", 10) || 1); const updatedSince = typeof body.updatedSince === "string" ? body.updatedSince : reset ? undefined : state.reconcile_updated_since ?? undefined;
  await database.query("UPDATE public.pancake_catalog_shop_bindings SET reconcile_status='running',reconcile_started_at=now(),reconcile_requested_from=now(),reconcile_last_error=NULL,updated_at=now() WHERE id=$1 AND organization_id=$2", [state.id, organizationId]);
  try {
    const result = await createPancakeCatalogClient(env).listProductsPage(shopId, { limit, updatedSince, page });
    let applied = 0;
    await withWorkerTransaction(database, async (tx) => {
      const normalized = result.products.map((product) => normalizePancakeProduct(product, state.currency_code));
      await applyNormalizedProducts(tx, organizationId, shopId, state.id, normalized);
      applied = normalized.length;
      const complete = result.page >= result.totalPages;
      if (complete && !updatedSince) {
        await tx.query("UPDATE public.pancake_catalog_read_projection SET available=false,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND binding_id=$3::uuid AND available=true AND updated_at < (SELECT reconcile_started_at FROM public.pancake_catalog_shop_bindings WHERE id=$3::uuid)", [organizationId, shopId, state.id]);
        await tx.query("UPDATE public.pancake_catalog_variation_projection SET available=false,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND binding_id=$3::uuid AND available=true AND updated_at < (SELECT reconcile_started_at FROM public.pancake_catalog_shop_bindings WHERE id=$3::uuid)", [organizationId, shopId, state.id]);
      }
      await tx.query("UPDATE public.pancake_catalog_shop_bindings SET reconcile_status=$1,reconcile_cursor=$2,reconcile_updated_since=$3,reconcile_completed_at=CASE WHEN $4 THEN now() ELSE reconcile_completed_at END,reconcile_fetched_count=reconcile_fetched_count+$5,reconcile_applied_count=reconcile_applied_count+$6,reconcile_skipped_count=reconcile_skipped_count+$7,reconcile_last_fetched_count=CASE WHEN $4 THEN $5 ELSE reconcile_last_fetched_count END,reconcile_last_applied_count=CASE WHEN $4 THEN $6 ELSE reconcile_last_applied_count END,updated_at=now() WHERE id=$8 AND organization_id=$9", [complete ? "completed" : "running", complete ? null : String(result.page + 1), updatedSince ?? null, complete, result.products.length, applied, Math.max(0, result.products.length - applied), state.id, organizationId]);
    });
    if (result.page < result.totalPages) {
      if (!env.COMMERCE_QUEUE) throw new Error("pancake_reconcile_queue_unavailable");
      await env.COMMERCE_QUEUE.send(createCommerceJob("pancake-catalog-reconcile.v1", {
        organizationId,
        shopId,
        limit,
        updatedSince,
      }));
    }
    return json({ ok: true, fetched: result.products.length, applied, skipped: Math.max(0, result.products.length - applied), page: result.page, totalPages: result.totalPages, status: result.page >= result.totalPages ? "completed" : "running" });
  } catch (error) {
    const code = error instanceof PancakeApiError ? error.code : error instanceof Error && error.message === "pancake_reconcile_queue_unavailable" ? error.message : "pancake_reconciliation_failed";
    await database.query("UPDATE public.pancake_catalog_shop_bindings SET reconcile_status='failed',reconcile_error_count=reconcile_error_count+1,reconcile_last_error=$1,updated_at=now() WHERE id=$2 AND organization_id=$3", [code, state.id, organizationId]);
    return json({ error: code }, error instanceof PancakeApiError && error.transient ? 503 : 502);
  }
}

export async function handlePancakeBindingAdmin(request: Request, database: WorkerDatabaseClient, env: PancakeCatalogEnv, shopId?: string): Promise<Response> {
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.CMS_ADMIN_JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  if (!claims) return json({ error: "unauthorized" }, 401);
  if (!can(claims, "integrations:pancake:manage")) return json({ error: "forbidden" }, 403);
  const organizationId = org(claims); if (!organizationId) return json({ error: "organization_claim_required" }, 403);
  if (request.method === "GET") {
    const requestedShopId = shopId ?? new URL(request.url).searchParams.get("shopId")?.trim() ?? null;
    const binding = await database.query<{
      shop_id: string;
      currency_code: string;
      enabled: boolean;
      reconcile_status: string | null;
      reconcile_completed_at: string | null;
      reconcile_last_fetched_count: number | null;
      reconcile_last_applied_count: number | null;
      reconcile_last_error: string | null;
      updated_at: string | null;
    }>(
      `SELECT shop_id,currency_code,enabled,reconcile_status,reconcile_completed_at,
              reconcile_last_fetched_count,reconcile_last_applied_count,reconcile_last_error,updated_at
         FROM public.pancake_catalog_shop_bindings
        WHERE organization_id=$1 AND enabled=true AND ($2::text IS NULL OR shop_id=$2)
        ORDER BY updated_at DESC LIMIT 1`,
      [organizationId, requestedShopId],
    );
    const row = binding.rows[0];
    return json({
      ok: true,
      binding: row ? {
        shopId: row.shop_id,
        currency: row.currency_code,
        enabled: row.enabled,
        reconcileStatus: row.reconcile_status ?? "idle",
        reconcileCompletedAt: iso(row.reconcile_completed_at),
        lastFetchedCount: row.reconcile_last_fetched_count ?? 0,
        lastAppliedCount: row.reconcile_last_applied_count ?? 0,
        lastError: row.reconcile_last_error,
        updatedAt: iso(row.updated_at),
      } : null,
    });
  }
  if (request.method === "DELETE") {
    if (!shopId) return json({ error: "shop_id_required" }, 400);
    const result = await database.query("UPDATE public.pancake_catalog_shop_bindings SET enabled=false,updated_at=now() WHERE organization_id=$1 AND shop_id=$2 AND enabled=true", [organizationId, shopId]);
    return result.rowCount ? json({ ok: true, shopId, enabled: false }) : json({ error: "pancake_shop_binding_not_found" }, 404);
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const parsed = await request.json().catch(() => ({})); const body = record(parsed) ? parsed : {};
  const requestedShopId = text(body.shopId ?? shopId); if (!requestedShopId || !/^[A-Za-z0-9_-]{1,128}$/.test(requestedShopId)) return json({ error: "shop_id_invalid" }, 400);
  try {
    const sourceShop = await createPancakeCatalogClient(env).getShop(requestedShopId);
    const result = await withWorkerTransaction(database, async (tx) => {
      await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [organizationId]);
      await tx.query("UPDATE public.pancake_catalog_shop_bindings SET enabled=false,updated_at=now() WHERE organization_id=$1 AND enabled=true", [organizationId]);
      const existing = await tx.query<{ id: string }>("SELECT id::text FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND shop_id=$2 ORDER BY updated_at DESC LIMIT 1 FOR UPDATE", [organizationId, requestedShopId]);
      if (existing.rows[0]?.id) {
        await tx.query("UPDATE public.pancake_catalog_shop_bindings SET enabled=true,currency_code=$2,reconcile_status='idle',reconcile_cursor=NULL,reconcile_updated_since=NULL,reconcile_last_error=NULL,updated_at=now() WHERE id=$1::uuid AND organization_id=$3", [existing.rows[0].id, sourceShop.currency, organizationId]);
        return existing.rows[0].id;
      }
      const inserted = await tx.query<{ id: string }>("INSERT INTO public.pancake_catalog_shop_bindings (organization_id,shop_id,enabled,currency_code,reconcile_status,reconcile_cursor,reconcile_updated_since,reconcile_fetched_count,reconcile_applied_count,reconcile_skipped_count,reconcile_error_count) VALUES ($1,$2,true,$3,'idle',NULL,NULL,0,0,0,0,0) RETURNING id::text", [organizationId, requestedShopId, sourceShop.currency]);
      return inserted.rows[0]?.id;
    });
    return json({ ok: true, shopId: requestedShopId, currency: sourceShop.currency, bindingId: result }, 201);
  } catch (error) {
    return json({ error: error instanceof PancakeApiError ? error.code : "pancake_binding_failed" }, error instanceof PancakeApiError && error.status === 404 ? 404 : 502);
  }
}
