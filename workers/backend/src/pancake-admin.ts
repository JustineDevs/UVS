import type { WorkerDatabaseClient } from "./database.ts";
import { verifyWorkerBearerToken, type WorkerAuthClaims } from "./auth.ts";
import { mapPancakeGatewayPayload } from "./api-gateway.ts";
import { assertConfiguredPancakeShop, assertPancakeOrganization, configuredPancakeShopId } from "./pancake-environment.ts";
import { evaluatePancakeCatalogPublication } from "./pancake-catalog.ts";

type Env = {
  APP_ENV?: string;
  CMS_ADMIN_JWT_SECRET?: string;
  SUPABASE_URL?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  PANCAKE_POS_API_KEY?: string;
  PANCAKE_SHOP_ID?: string;
  PANCAKE_POS_API_URL?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  fetch?: typeof fetch;
};

type PancakeResource =
  | "catalog_quality"
  | "orders"
  | "customers"
  | "products"
  | "warehouses"
  | "inventory_histories"
  | "order_source"
  | "order_tags"
  | "e_invoices"
  | "employees"
  | "analytics_sale";
type UpstreamPancakeResource = Exclude<PancakeResource, "catalog_quality">;

const RESOURCES = new Set<PancakeResource>([
  "catalog_quality", "orders", "customers", "products", "warehouses", "inventory_histories",
  "order_source", "order_tags", "e_invoices", "employees", "analytics_sale",
]);
const RESOURCE_PATHS: Record<UpstreamPancakeResource, (_shopId: string) => string> = {
  orders: (id) => `/shops/${encodeURIComponent(id)}/orders`,
  customers: (id) => `/shops/${encodeURIComponent(id)}/customers`,
  products: (id) => `/shops/${encodeURIComponent(id)}/products/variations`,
  warehouses: (id) => `/shops/${encodeURIComponent(id)}/warehouses`,
  inventory_histories: (id) => `/shops/${encodeURIComponent(id)}/inventory_histories`,
  order_source: (id) => `/shops/${encodeURIComponent(id)}/order_source`,
  order_tags: (id) => `/shops/${encodeURIComponent(id)}/orders/tags`,
  e_invoices: (id) => `/shops/${encodeURIComponent(id)}/list_einvoices/`,
  employees: (id) => `/shops/${encodeURIComponent(id)}/users`,
  analytics_sale: (id) => `/shops/${encodeURIComponent(id)}/analytics/sale`,
};
const BASE_URL = "https://pos.pages.fm/api/v1";
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

function isLocalSimulation(env: Env): boolean {
  return env.UVS_E2E_LOCAL === "1" && env.UVS_STRESS_PROFILE === "local-simulated";
}

function simulatedPayload(resource: string, shopId?: string): Record<string, unknown> {
  if (resource === "shops") {
    return {
      configured: true,
      provider: "pancake_pos",
      resource,
      data: [{ id: 900000001, name: "Local simulated shop", avatarUrl: null, pages: [] }],
    };
  }
  return { configured: true, provider: "pancake_pos", resource, shopId, data: [] };
}

function json(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function canRead(claims: WorkerAuthClaims): boolean {
  const permissions = Array.isArray(claims.permissions) ? claims.permissions : [];
  return claims.role === "owner" || claims.role === "admin" || permissions.some((permission) => permission === "*" || permission === "settings:read");
}

function boundedQuery(source: URLSearchParams): URLSearchParams {
  const result = new URLSearchParams();
  const allowed = new Set(["limit", "page_size", "offset", "page", "search", "keyword", "status", "from", "to", "start_date", "end_date", "sort"]);
  for (const [key, value] of source) {
    if (!allowed.has(key) || value.length > 200) continue;
    if (key === "limit" || key === "page_size") {
      const number = Number(value);
      if (Number.isFinite(number)) result.set(key, String(Math.min(Math.max(Math.trunc(number), 1), 100)));
    } else if (key === "offset" || key === "page") {
      const number = Number(value);
      if (Number.isFinite(number)) result.set(key, String(Math.min(Math.max(Math.trunc(number), 0), 100_000)));
    } else result.set(key, value);
  }
  return result;
}

async function upstreamJson(url: URL, apiKey: string, fetcher: typeof fetch): Promise<unknown> {
  url.searchParams.set("api_key", apiKey);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetcher(url, { headers: { Accept: "application/json" }, signal: controller.signal, redirect: "error" });
    const declaredSize = Number(response.headers.get("content-length") ?? 0);
    if (declaredSize > MAX_RESPONSE_BYTES) {
      await response.body?.cancel();
      throw new Error("pancake_response_too_large");
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("pancake_upstream_failed");
    }
    if (!response.body) return null;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_RESPONSE_BYTES) {
          await reader.cancel();
          throw new Error("pancake_response_too_large");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const body = new TextDecoder().decode(bytes);
    return body ? JSON.parse(body) as unknown : null;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeShop(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  if (!Number.isFinite(id)) return null;
  const pages = Array.isArray(row.pages) ? row.pages.flatMap((page) => {
    if (!page || typeof page !== "object" || Array.isArray(page)) return [];
    const item = page as Record<string, unknown>;
    const settings = item.settings && typeof item.settings === "object" ? item.settings as Record<string, unknown> : {};
    return [{ id: String(item.id ?? ""), name: String(item.name ?? "Unnamed page"), platform: typeof item.platform === "string" ? item.platform : null, autoCreateOrder: typeof settings.auto_create_order === "boolean" ? settings.auto_create_order : null }];
  }) : [];
  return { id, name: String(row.name ?? `Shop ${id}`), avatarUrl: typeof row.avatar_url === "string" ? row.avatar_url : null, pages };
}

export async function handleAdminPancakeIntegrationRequest(
  request: Request,
  database: WorkerDatabaseClient,
  env: Env,
  fetcher: typeof fetch = env.fetch ?? fetch,
): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.CMS_ADMIN_JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  if (!claims) return json({ error: "unauthorized" }, 401);
  if (!canRead(claims)) return json({ error: "forbidden" }, 403);
  const organizationId = claims.organization_id ?? claims.org_id;
  if (typeof organizationId !== "string" || !organizationId.trim()) return json({ error: "organization_claim_required" }, 403);
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource") ?? "shops";
  if (resource !== "shops" && !RESOURCES.has(resource as PancakeResource)) return json({ error: "unsupported_resource" }, 400);
  const payload = (configured: boolean, data: unknown, extra: Record<string, unknown> = {}) => json({ configured, provider: "pancake_pos", resource, data, ...extra });
  if (isLocalSimulation(env)) return json(simulatedPayload(resource, url.searchParams.get("shopId") ?? undefined));
  const configuredShop = configuredPancakeShopId(env);
  if (!configuredShop) return payload(false, [], { message: "Configure PANCAKE_SHOP_ID on this Worker before using Pancake." });
  const runtimeShop = assertConfiguredPancakeShop(env, configuredShop);
  if (!runtimeShop.ok) return json({ error: runtimeShop.code }, runtimeShop.code === "pancake_shop_not_allowed" ? 403 : 503);
  const runtimeOrganization = assertPancakeOrganization(env, organizationId);
  if (!runtimeOrganization.ok) return json({ error: runtimeOrganization.code }, 403);
  if (resource === "catalog_quality") {
    const shopId = url.searchParams.get("shopId")?.trim();
    const allowed = assertConfiguredPancakeShop(env, shopId);
    if (!allowed.ok) return json({ error: allowed.code }, allowed.code === "pancake_shop_not_allowed" ? 403 : 503);
    const rows = await database.query<Record<string, unknown>>(
      `SELECT v.pancake_product_id,v.pancake_variation_id,v.name,v.price_major,v.availability,v.purchase_mapping,v.available,p.images,p.metadata AS product_metadata
         FROM public.pancake_catalog_variation_projection v
         LEFT JOIN public.pancake_catalog_read_projection p
           ON p.organization_id=v.organization_id AND p.shop_id=v.shop_id AND p.pancake_product_id=v.pancake_product_id
        WHERE v.organization_id=$1 AND v.shop_id=$2
        ORDER BY v.updated_at DESC
        LIMIT 100`,
      [organizationId.trim(), allowed.shopId],
    );
    const products = rows.rows.map((row) => {
      const quality = evaluatePancakeCatalogPublication({
        pancakeProductId: row.pancake_product_id,
        pancakeVariationId: row.pancake_variation_id,
        name: row.name,
        price: row.price_major,
        availability: row.availability,
        images: Array.isArray(row.images) ? row.images : [],
        purchaseMapping: row.purchase_mapping,
        metadata: row.product_metadata,
      });
      return {
        productId: String(row.pancake_product_id ?? ""),
        variationId: String(row.pancake_variation_id ?? ""),
        name: String(row.name ?? "Unnamed product"),
        publishable: quality.publishable,
        issues: quality.issues,
        warnings: quality.warnings,
      };
    });
    const issueCounts: Record<string, number> = {};
    const warningCounts: Record<string, number> = {};
    for (const product of products) {
      for (const issue of product.issues) issueCounts[issue] = (issueCounts[issue] ?? 0) + 1;
      for (const warning of product.warnings) warningCounts[warning] = (warningCounts[warning] ?? 0) + 1;
    }
    return payload(true, products, {
      shopId: allowed.shopId,
      summary: {
        rowsChecked: products.length,
        publishableRows: products.filter((product) => product.publishable).length,
        blockedRows: products.filter((product) => !product.publishable).length,
        issueCounts,
        warningCounts,
      },
    });
  }
  const apiKey = env.PANCAKE_POS_API_KEY?.trim();
  if (!apiKey) return payload(false, [], { message: "Connect Pancake by configuring PANCAKE_POS_API_KEY on the Cloudflare Worker." });
  const base = new URL((env.PANCAKE_POS_API_URL?.trim() || BASE_URL).replace(/\/$/u, ""));
  try {
    if (resource === "shops") {
      const body = await upstreamJson(new URL(`${base.toString()}/shops`), apiKey, fetcher) as { shops?: unknown } | null;
      const shops = Array.isArray(body?.shops) ? body.shops.flatMap((shop) => { const normalized = normalizeShop(shop); return normalized && String(normalized.id) === configuredShop ? [normalized] : []; }) : [];
      return payload(true, shops);
    }
    const upstreamResource = resource as UpstreamPancakeResource;
    const shopId = url.searchParams.get("shopId")?.trim();
    const allowed = assertConfiguredPancakeShop(env, shopId);
    if (!allowed.ok) return json({ error: allowed.code }, allowed.code === "pancake_shop_not_allowed" ? 403 : 503);
    const upstream = new URL(`${base.toString()}${RESOURCE_PATHS[upstreamResource](allowed.shopId)}`);
    for (const [key, value] of boundedQuery(url.searchParams)) upstream.searchParams.set(key, value);
    return payload(true, mapPancakeGatewayPayload(await upstreamJson(upstream, apiKey, fetcher)), { shopId: allowed.shopId });
  } catch (error) {
    const status = error instanceof Error && error.name === "AbortError" ? 503 : 502;
    return json({ error: status === 503 ? "pancake_upstream_timeout" : "pancake_upstream_failed" }, status);
  }
}
