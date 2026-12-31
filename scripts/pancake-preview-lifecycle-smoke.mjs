#!/usr/bin/env node

import dotenv from "dotenv";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import process from "node:process";

dotenv.config({ path: ".env.local", override: false });

const PREVIEW_TENANT = "uvs-preview";
const PREVIEW_SHOP = "1943092442";
const PREVIEW_POS_ORIGIN = "https://pos.pages.fm";
const DEFAULT_PRODUCTS = 25;
const DEFAULT_VARIATIONS = 2;
const MAX_PRODUCTS = 100;
const MAX_VARIATIONS = 5;
const CATALOG_READY_ATTEMPTS = 120;
const IMAGE = "https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=640&q=80";
const execFileAsync = promisify(execFile);

function fail(error, details = {}) {
  console.error(JSON.stringify({ ok: false, error, ...details }, null, 2));
  process.exitCode = 1;
}

function count(value, fallback, maximum, label) {
  const result = value == null || value === "" ? fallback : Number(value);
  if (!Number.isInteger(result) || result < 1 || result > maximum) throw new Error(`${label}_out_of_bounds`);
  return result;
}

function runtime(env) {
  if (env.UVS_PREVIEW_SMOKE_ALLOW_MUTATION !== "1") throw new Error("preview_smoke_mutation_opt_in_required");
  if (env.APP_ENV !== "dev") throw new Error("preview_smoke_requires_dev");
  if (env.DEFAULT_ORGANIZATION_ID !== PREVIEW_TENANT) throw new Error("preview_smoke_requires_preview_tenant");
  if (env.PANCAKE_SHOP_ID !== PREVIEW_SHOP) throw new Error("preview_smoke_requires_preview_shop");
  if (env.PANCAKE_ORDER_CREATION_ENABLED !== "false") throw new Error("preview_smoke_requires_order_creation_disabled");
  if (env.UVS_STRESS_PROFILE !== "sandbox-mutation") throw new Error("preview_smoke_requires_sandbox_mutation_profile");
  const base = String(env.PANCAKE_POS_API_URL || "").replace(/\/$/u, "");
  const key = String(env.PANCAKE_POS_API_KEY || "").trim();
  const warehouse = String(env.PANCAKE_PREVIEW_WAREHOUSE_ID || "").trim();
  const localProjection = env.UVS_PREVIEW_SMOKE_LOCAL_PROJECTION === "1";
  const cronSecret = String(env.UVS_STRESS_CRON_SECRET || "").trim();
  if (!base || !key || !warehouse || (!localProjection && !cronSecret)) throw new Error(localProjection ? "preview_smoke_credentials_or_warehouse_missing" : "preview_smoke_credentials_warehouse_or_cron_secret_missing");
  if (localProjection && !String(env.APP_DB_URL || "").trim()) throw new Error("preview_smoke_local_projection_database_missing");
  let origin;
  try { origin = new URL(base).origin; } catch { throw new Error("preview_smoke_pos_url_invalid"); }
  if (origin !== PREVIEW_POS_ORIGIN) throw new Error("preview_smoke_requires_approved_pos_origin");
  const worker = String(env.UVS_STRESS_WORKER_ORIGIN || "http://127.0.0.1:8787").replace(/\/$/u, "");
  try { new URL(worker); } catch { throw new Error("preview_smoke_worker_url_invalid"); }
  return {
    base,
    key,
    warehouse,
    cronSecret,
    localProjection,
    worker,
    persistent: env.UVS_PREVIEW_SMOKE_PERSIST === "1",
    products: count(env.UVS_PREVIEW_SMOKE_PRODUCT_COUNT, DEFAULT_PRODUCTS, MAX_PRODUCTS, "preview_product_count"),
    variations: count(env.UVS_PREVIEW_SMOKE_VARIATIONS_PER_PRODUCT, DEFAULT_VARIATIONS, MAX_VARIATIONS, "preview_variation_count"),
  };
}

function endpoint(ctx, path, query = {}) {
  const url = new URL(`${ctx.base}${path}`);
  url.searchParams.set("api_key", ctx.key);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, String(value));
  return url;
}

async function request(ctx, path, init = {}, label, query) {
  const response = await fetch(endpoint(ctx, path, query), {
    ...init,
    headers: { Accept: "application/json", "content-type": "application/json", ...(init.headers || {}) },
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${label}_http_${response.status}`);
  return body;
}

function rows(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.products)) return body.products;
  return [];
}

async function listFixtures(ctx, prefix) {
  const result = [];
  const first = await request(ctx, `/shops/${ctx.shop}/products/variations`, {}, "pancake_fixture_list", { page_number: 1, page_size: 100 });
  const pages = Math.min(Math.max(Number(first?.total_pages ?? 1) || 1, 1), 100);
  result.push(...rows(first));
  for (let page = 2; page <= pages; page += 1) {
    result.push(...rows(await request(ctx, `/shops/${ctx.shop}/products/variations`, {}, "pancake_fixture_list", { page_number: page, page_size: 100 })));
  }
  return result.filter((row) => String(row?.product?.name || row?.product_name || row?.name || "").startsWith(prefix));
}

async function waitForFixtures(ctx, prefix, expected, quantity, present, predicate = () => true) {
  let last = [];
  for (let attempt = 0; attempt < 20; attempt += 1) {
    last = await listFixtures(ctx, prefix);
    const matched = present
      ? last.length === expected && (quantity == null || last.every((row) => Number(row?.remain_quantity) === quantity)) && last.every(predicate)
      : last.length === 0;
    if (matched) return last;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  throw new Error(`pancake_fixture_${present ? "verification" : "cleanup"}_timeout`);
}

async function verifyStorefront(ctx, prefix, expected, quantity) {
  let observed = { products: 0, variations: 0 };
  let lastStatus = 200;
  for (let attempt = 0; attempt < CATALOG_READY_ATTEMPTS; attempt += 1) {
    const response = await fetch(`${ctx.worker}/store/pancake/catalog?limit=100&q=${encodeURIComponent(prefix)}`, { headers: { Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(20_000) });
    const body = await response.json().catch(() => null);
    lastStatus = response.status;
    if (response.status === 503) {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      continue;
    }
    if (!response.ok) throw new Error(`storefront_projection_http_${response.status}`);
    const products = Array.isArray(body?.products) ? body.products.filter((product) => String(product?.title || product?.name || "").startsWith(prefix)) : [];
    const variants = products.flatMap((product) => Array.isArray(product?.variants) ? product.variants : []);
    observed = { products: products.length, variations: variants.length };
    if (products.length === expected && variants.length === expected * ctx.variations && variants.every((variant) => Number(variant?.inventory_quantity) === quantity)) return { ...observed, quantity };
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  if (lastStatus === 503) throw new Error("storefront_projection_unavailable_503_after_reconciliation");
  throw new Error(`storefront_projection_mismatch_${observed.products}products_${observed.variations}variations`);
}

async function requestCatalogReconcile(ctx) {
  const response = await fetch(`${ctx.worker}/internal/cron/pancake-catalog-reconcile?scope=preview-smoke`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${ctx.cronSecret}` },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`storefront_reconcile_http_${response.status}`);
  const result = await response.json().catch(() => null);
  if (result?.ok !== true || result.bindings !== 1 || result.enqueued !== 1) {
    throw new Error(`storefront_reconcile_not_enqueued_${Number(result?.bindings || 0)}bindings_${Number(result?.enqueued || 0)}jobs`);
  }
  return result;
}

async function createProduct(ctx, name, index) {
  const variations = Array.from({ length: ctx.variations }, (_, variation) => ({
    fields: [{ name: "Smoke", value: String(variation + 1) }],
    images: [IMAGE],
    retail_price: 100 + index,
    is_hidden: false,
    variations_warehouses: [{ remain_quantity: 0, warehouse_id: ctx.warehouse }],
  }));
  await request(ctx, `/shops/${ctx.shop}/products`, {
    method: "POST",
    body: JSON.stringify({ product: { name, type: "product", is_published: true, variations } }),
  }, "pancake_fixture_create");
}

function groupFixtures(fixtures) {
  const grouped = new Map();
  for (const row of fixtures) {
    const id = String(row.product_id || row.product?.id || "");
    if (!id) continue;
    grouped.set(id, [...(grouped.get(id) || []), row]);
  }
  return grouped;
}

async function runLocalProjection(ctx, prefix, expected, productCount = ctx.products - 1) {
  const { stdout, stderr } = await execFileAsync("pnpm", ["exec", "tsx", "scripts/pancake-preview-local-projection-smoke.ts"], {
    env: { ...process.env, UVS_PREVIEW_SMOKE_PREFIX: prefix, UVS_PREVIEW_SMOKE_EXPECT: expected, UVS_PREVIEW_SMOKE_PRODUCT_COUNT: String(productCount) },
    maxBuffer: 2 * 1024 * 1024,
  });
  if (stderr.trim()) console.error(stderr.trim());
  const result = JSON.parse(stdout.trim());
  return { mode: result.mode, expected: result.expected, products: result.products, variants: result.variants };
}

async function main() {
  const ctx = runtime(process.env);
  ctx.shop = PREVIEW_SHOP;
  const prefix = ctx.persistent ? "UVS-SMOKE-FIXTURE-" : `UVS-SMOKE-${Date.now()}-`;
  const productIds = new Set();
  const deletedProductIds = new Set();
  const variationCount = ctx.products * ctx.variations;
  try {
    const existing = ctx.persistent ? await listFixtures(ctx, prefix) : [];
    const existingProducts = groupFixtures(existing);
    const fixtureTarget = ctx.persistent ? ctx.products : ctx.products;
    for (let index = existingProducts.size + 1; index <= fixtureTarget; index += 1) {
      await createProduct(ctx, `${prefix}${String(index).padStart(3, "0")}`, index);
    }
    const listed = await waitForFixtures(ctx, prefix, variationCount, ctx.persistent ? null : 0, true);
    const grouped = groupFixtures(listed);
    if (grouped.size < ctx.products) throw new Error("pancake_fixture_product_count_mismatch");
    const selected = [...grouped.entries()].slice(0, ctx.products);
    const created = selected.flatMap(([, variations]) => variations);
    for (const [productId, variations] of grouped) {
      if (!selected.some(([selectedProductId]) => selectedProductId === productId)) continue;
      productIds.add(productId);
      await request(ctx, `/shops/${ctx.shop}/products/${encodeURIComponent(productId)}`, { method: "PUT", body: JSON.stringify({ product: { name: `${prefix}EDITED-${productId}`, type: "product", is_published: true, variations: variations.map((row) => ({ id: row.id, fields: row.fields || [], images: [IMAGE], retail_price: Number(row.retail_price || 101), is_hidden: false, variations_warehouses: [{ remain_quantity: 0, warehouse_id: ctx.warehouse }] })) } }) }, "pancake_fixture_edit");
    }
    await request(ctx, `/shops/${ctx.shop}/variations/update_quantity`, { method: "POST", body: JSON.stringify({ is_actual_remain_quantity: true, variations_warehouses: created.map((row) => ({ variation_id: row.id, remain_quantity: 7, warehouse_id: ctx.warehouse })) }) }, "pancake_fixture_inventory_update");
    await waitForFixtures(
      ctx,
      prefix,
      variationCount,
      7,
      true,
      (row) => String(row?.product?.name || row?.product_name || row?.name || "").includes(`${prefix}EDITED-`),
    );
    let storefront;
    if (ctx.persistent) {
      const deletePrefix = `UVS-SMOKE-DELETE-${Date.now()}-`;
      await createProduct(ctx, `${deletePrefix}1`, 999);
      const deleteRows = await waitForFixtures(ctx, deletePrefix, ctx.variations, 0, true);
      const deletedProductId = String(deleteRows[0].product_id || deleteRows[0].product?.id);
      await request(ctx, `/shops/${ctx.shop}/products/${encodeURIComponent(deletedProductId)}`, { method: "DELETE" }, "pancake_fixture_delete");
      deletedProductIds.add(deletedProductId);
      await waitForFixtures(ctx, deletePrefix, 0, 0, false);
      storefront = ctx.localProjection
        ? { localProjection: await runLocalProjection(ctx, prefix, "present", ctx.products) }
        : (await requestCatalogReconcile(ctx), await verifyStorefront(ctx, prefix, ctx.products, 7));
      console.log(JSON.stringify({ ok: true, prefix, productsCreated: ctx.products, productDeleted: 1, variationsUpdated: variationCount, inventoryQuantity: 7, storefront, cleanup: "persistent-fixtures-retained", fixturePolicy: "UVS-SMOKE-FIXTURE-* is Preview-only and explicitly opt-in" }, null, 2));
    } else {
      const deletedProductId = [...productIds][0];
      await request(ctx, `/shops/${ctx.shop}/products/${encodeURIComponent(deletedProductId)}`, { method: "DELETE" }, "pancake_fixture_delete");
      deletedProductIds.add(deletedProductId);
      await waitForFixtures(ctx, prefix, variationCount - ctx.variations, 7, true);
      storefront = ctx.localProjection
        ? { localProjection: await runLocalProjection(ctx, prefix, "present") }
        : (await requestCatalogReconcile(ctx), await verifyStorefront(ctx, prefix, ctx.products - 1, 7));
      console.log(JSON.stringify({ ok: true, prefix, productsCreated: ctx.products, productDeleted: 1, variationsUpdated: variationCount, inventoryQuantity: 7, storefront, cleanup: "pending" }, null, 2));
    }
  } finally {
    if (!ctx.persistent) {
      const fixtures = await listFixtures(ctx, prefix).catch(() => []);
      for (const row of fixtures) if (row.product_id || row.product?.id) productIds.add(String(row.product_id || row.product.id));
      const cleanupProductIds = [...productIds].filter((productId) => !deletedProductIds.has(productId));
      if (cleanupProductIds.length > 0) {
        await request(ctx, `/shops/${ctx.shop}/products/update_hide`, { method: "PUT", body: JSON.stringify({ is_hide: true, product_ids: cleanupProductIds }) }, "pancake_fixture_cleanup");
        const remaining = await waitForFixtures(ctx, prefix, 0, 0, false);
        if (ctx.localProjection) await runLocalProjection(ctx, prefix, "absent");
        console.log(JSON.stringify({ cleanup: "hidden", productIdsHidden: cleanupProductIds.length, productIdsDeleted: deletedProductIds.size, remainingVisible: remaining.length }));
      }
    }
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
