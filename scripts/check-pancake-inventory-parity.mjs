#!/usr/bin/env node

import dotenv from "dotenv";
import process from "node:process";

const root = new URL("../", import.meta.url).pathname;
const envFile = process.argv.includes("--production") ? ".env.production" : ".env.local";
// Explicit CI/command-line safety variables must win over the local file.
// A checked-in or shell-provided target may never be silently replaced by a
// developer machine's .env.local values.
dotenv.config({ path: `${root}${envFile}`, override: false });

function fail(message, details = {}) {
  console.error(JSON.stringify({ ok: false, error: message, ...details }, null, 2));
  process.exitCode = 1;
}

export function validateInventoryParityRuntime(env) {
  const target = env.UVS_INVENTORY_PARITY_TARGET || "local";
  if (!new Set(["local", "preview"]).has(target)) throw new Error("inventory_parity_target_invalid");
  if (env.APP_ENV !== "dev") throw new Error("inventory_parity_requires_dev_profile");
  if (target === "local" && env.UVS_E2E_LOCAL !== "1") throw new Error("inventory_parity_requires_local_dev_profile");
  if (target === "preview" && env.UVS_INVENTORY_PARITY_ALLOW_REMOTE !== "1") throw new Error("inventory_parity_remote_opt_in_required");
  if (env.PANCAKE_ORDER_CREATION_ENABLED !== "false") throw new Error("inventory_parity_requires_order_creation_disabled");
  if (env.DEFAULT_ORGANIZATION_ID !== "uvs-preview") throw new Error("inventory_parity_requires_preview_tenant");
  if (env.PANCAKE_SHOP_ID !== "1943092442") throw new Error("inventory_parity_requires_preview_shop");
  const providerBase = String(env.PANCAKE_POS_API_URL || "").replace(/\/$/u, "");
  let providerOrigin;
  try { providerOrigin = new URL(providerBase).origin; } catch { throw new Error("pancake_provider_origin_invalid"); }
  if (providerOrigin !== "https://pos.pages.fm") throw new Error("inventory_parity_requires_approved_pancake_origin");
  return { providerOrigin, shopId: env.PANCAKE_SHOP_ID, organizationId: env.DEFAULT_ORGANIZATION_ID };
}

export function inventoryParityWorkerOrigin(env) {
  const target = env.UVS_INVENTORY_PARITY_TARGET || "local";
  const configured = String(env.UVS_STRESS_WORKER_ORIGIN || (target === "preview" ? "https://uvs-backend-preview.pcg0255.workers.dev" : "http://127.0.0.1:8787"));
  let url;
  try { url = new URL(configured); } catch { throw new Error("worker_origin_must_be_absolute"); }
  if (target === "local" && !["127.0.0.1", "localhost", "::1"].includes(url.hostname)) throw new Error("worker_origin_must_be_local");
  if (target === "preview" && url.origin !== "https://uvs-backend-preview.pcg0255.workers.dev") throw new Error("worker_origin_must_be_preview_worker");
  return url.origin;
}

function rowsFrom(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.products)) return body.products;
  return [];
}

export function sourceVariation(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const productId = row.product_id ?? row.productId ?? (row.product && typeof row.product === "object" ? row.product.id : row.id);
  const variationId = row.variation_id ?? row.variationId ?? (row.product_id ? row.id : null);
  if (productId == null || variationId == null) return null;
  const product = row.product && typeof row.product === "object" && !Array.isArray(row.product) ? row.product : null;
  const sellable = typeof row.sellable === "boolean"
    ? row.sellable
    : typeof row.is_sellable === "boolean"
      ? row.is_sellable
      : typeof row.is_hidden === "boolean" || typeof row.is_locked === "boolean" || typeof product?.is_published === "boolean"
        ? product?.is_published === false || row.is_hidden === true || row.is_locked === true ? false : true
        : null;
  return { productId: String(productId), variationId: String(variationId), quantity: row.remain_quantity == null ? null : Number(row.remain_quantity), available: sellable };
}

export function compareInventoryParity(sourceRows, storefrontRows) {
  const duplicateIds = (rows) => {
    const counts = new Map();
    for (const row of rows) counts.set(row.variationId, (counts.get(row.variationId) || 0) + 1);
    return [...counts.entries()].filter(([, count]) => count > 1).map(([variationId]) => variationId).sort();
  };
  const duplicateVariationIds = {
    pos: duplicateIds(sourceRows),
    storefront: duplicateIds(storefrontRows),
  };
  const invalidQuantities = [...sourceRows, ...storefrontRows].flatMap((row, index, all) => {
    const side = index < sourceRows.length ? "pos" : "storefront";
    return Number.isSafeInteger(row.quantity) && row.quantity >= 0
      ? []
      : [{ side, variationId: row.variationId, quantity: row.quantity }];
  });
  const unknownAvailability = [...sourceRows, ...storefrontRows].flatMap((row, index) => {
    const side = index < sourceRows.length ? "pos" : "storefront";
    return typeof row.available === "boolean"
      ? []
      : [{ side, variationId: row.variationId, available: row.available }];
  });
  const sourceById = new Map(sourceRows.map((row) => [row.variationId, row]));
  const storefrontById = new Map(storefrontRows.map((row) => [row.variationId, row]));
  const missingFromStorefront = sourceRows
    .filter((row) => !storefrontById.has(row.variationId))
    .map((row) => row.variationId);
  const extraInStorefront = storefrontRows
    .filter((row) => !sourceById.has(row.variationId))
    .map((row) => row.variationId);
  const quantityMismatches = sourceRows.flatMap((row) => {
    const actual = storefrontById.get(row.variationId);
    return actual && row.quantity !== actual.quantity
      ? [{ variationId: row.variationId, pos: row.quantity, storefront: actual.quantity }]
      : [];
  });
  const productMismatches = [...sourceById.values()].flatMap((row) => {
    const actual = storefrontById.get(row.variationId);
    return actual && row.productId !== actual.productId
      ? [{ variationId: row.variationId, pos: row.productId, storefront: actual.productId }]
      : [];
  });
  const availabilityMismatches = sourceRows.flatMap((row) => {
    const actual = storefrontById.get(row.variationId);
    return actual && typeof row.available === "boolean" && typeof actual.available === "boolean" && row.available !== actual.available
      ? [{ variationId: row.variationId, pos: row.available, storefront: actual.available }]
      : [];
  });
  return {
    ok: missingFromStorefront.length === 0 &&
      extraInStorefront.length === 0 &&
      quantityMismatches.length === 0 &&
      productMismatches.length === 0 &&
      availabilityMismatches.length === 0 &&
      unknownAvailability.length === 0 &&
      duplicateVariationIds.pos.length === 0 &&
      duplicateVariationIds.storefront.length === 0 &&
      invalidQuantities.length === 0,
    sourceCount: sourceRows.length,
    storefrontCount: storefrontRows.length,
    missingFromStorefront,
    extraInStorefront,
    quantityMismatches,
    productMismatches,
    availabilityMismatches,
    unknownAvailability,
    duplicateVariationIds,
    invalidQuantities,
  };
}

async function getJson(url, label) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(15_000) });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${label}_http_${response.status}`);
  return body;
}

export function storefrontVariationRows(body) {
  return (Array.isArray(body?.products) ? body.products : [])
    .flatMap((product) => Array.isArray(product?.variants) ? product.variants.map((variant) => ({
      productId: String(variant.product_id ?? product.id),
      variationId: String(variant.id),
      quantity: variant.inventory_quantity == null ? null : Number(variant.inventory_quantity),
      available: typeof variant.available === "boolean" ? variant.available : null,
    })) : []);
}

async function getStorefrontVariationRowsForProducts(workerOrigin, productIds) {
  const rows = [];
  const seen = new Set();
  const uniqueProductIds = [...new Set(productIds)].sort();
  for (let start = 0; start < uniqueProductIds.length; start += 10) {
    const pageBodies = await Promise.all(uniqueProductIds.slice(start, start + 10).map((productId) =>
      getJson(`${workerOrigin}/store/pancake/catalog?limit=100&id=${encodeURIComponent(productId)}`, "storefront_catalog_product"),
    ));
    for (const body of pageBodies) {
      for (const row of storefrontVariationRows(body)) {
        if (!seen.has(row.variationId)) {
          seen.add(row.variationId);
          rows.push(row);
        }
      }
    }
  }
  return rows;
}

async function main() {
  const runtime = validateInventoryParityRuntime(process.env);
  const providerBase = String(process.env.PANCAKE_POS_API_URL || "").replace(/\/$/u, "");
  const apiKey = String(process.env.PANCAKE_POS_API_KEY || "").trim();
  if (!providerBase || !apiKey) throw new Error("pancake_read_credentials_missing");
  const workerOrigin = inventoryParityWorkerOrigin(process.env);

  const source = [];
  const firstUrl = new URL(`${providerBase}/shops/${encodeURIComponent(process.env.PANCAKE_SHOP_ID)}/products/variations`);
  firstUrl.searchParams.set("page_number", "1");
  firstUrl.searchParams.set("page_size", "100");
  firstUrl.searchParams.set("api_key", apiKey);
  const first = await getJson(firstUrl, "pancake_inventory");
  const totalPages = Math.min(Math.max(Number(first?.total_pages ?? 1) || 1, 1), 100);
  source.push(...rowsFrom(first));
  for (let page = 2; page <= totalPages; page += 1) {
    const pageUrl = new URL(firstUrl);
    pageUrl.searchParams.set("page_number", String(page));
    source.push(...rowsFrom(await getJson(pageUrl, "pancake_inventory")));
  }
  const sourceRows = source.map(sourceVariation).filter(Boolean);
  if (!sourceRows.length) {
    fail("pancake_inventory_source_empty", {
      providerOrigin: runtime.providerOrigin,
      shopId: runtime.shopId,
      totalPages,
      totalEntries: Number(first?.total_entries ?? first?.totalEntries ?? 0) || 0,
      rawRowCount: source.length,
    });
    return;
  }

  const storefrontRows = await getStorefrontVariationRowsForProducts(workerOrigin, sourceRows.map((row) => row.productId));
  const result = compareInventoryParity(sourceRows, storefrontRows);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], "file://").href) {
  main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
}
