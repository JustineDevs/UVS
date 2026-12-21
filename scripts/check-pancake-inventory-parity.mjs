#!/usr/bin/env node

import dotenv from "dotenv";
import process from "node:process";

const root = new URL("../", import.meta.url).pathname;
const envFile = process.argv.includes("--production") ? ".env.production" : ".env.local";
dotenv.config({ path: `${root}${envFile}`, override: true });

function fail(message, details = {}) {
  console.error(JSON.stringify({ ok: false, error: message, ...details }, null, 2));
  process.exitCode = 1;
}

function localOrigin(value, name) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${name}_must_be_absolute`); }
  if (!url.hostname || !["127.0.0.1", "localhost", "::1"].includes(url.hostname)) throw new Error(`${name}_must_be_local`);
  return url.origin;
}

function rowsFrom(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.products)) return body.products;
  return [];
}

function sourceVariation(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const productId = row.product_id ?? row.productId ?? (row.product && typeof row.product === "object" ? row.product.id : row.id);
  const variationId = row.variation_id ?? row.variationId ?? (row.product_id ? row.id : null);
  if (productId == null || variationId == null) return null;
  return { productId: String(productId), variationId: String(variationId), quantity: row.remain_quantity == null ? null : Number(row.remain_quantity) };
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
  return {
    ok: missingFromStorefront.length === 0 &&
      extraInStorefront.length === 0 &&
      quantityMismatches.length === 0 &&
      productMismatches.length === 0 &&
      duplicateVariationIds.pos.length === 0 &&
      duplicateVariationIds.storefront.length === 0 &&
      invalidQuantities.length === 0,
    sourceCount: sourceRows.length,
    storefrontCount: storefrontRows.length,
    missingFromStorefront,
    extraInStorefront,
    quantityMismatches,
    productMismatches,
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

async function main() {
  if (process.env.APP_ENV !== "dev" || process.env.UVS_E2E_LOCAL !== "1") throw new Error("inventory_parity_requires_local_dev_profile");
  if (process.env.PANCAKE_ORDER_CREATION_ENABLED !== "false") throw new Error("inventory_parity_requires_order_creation_disabled");
  if (process.env.PANCAKE_SHOP_ID !== "1943092442") throw new Error("inventory_parity_requires_preview_shop");
  const providerBase = String(process.env.PANCAKE_POS_API_URL || "").replace(/\/$/u, "");
  const apiKey = String(process.env.PANCAKE_POS_API_KEY || "").trim();
  if (!providerBase || !apiKey) throw new Error("pancake_read_credentials_missing");
  const workerOrigin = localOrigin(process.env.UVS_STRESS_WORKER_ORIGIN || "http://127.0.0.1:8787", "worker_origin");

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
      providerOrigin: new URL(providerBase).origin,
      shopId: process.env.PANCAKE_SHOP_ID,
      totalPages,
      totalEntries: Number(first?.total_entries ?? first?.totalEntries ?? 0) || 0,
      rawRowCount: source.length,
    });
    return;
  }

  const storefront = await getJson(`${workerOrigin}/store/pancake/catalog?limit=100`, "storefront_catalog");
  const storefrontRows = (Array.isArray(storefront?.products) ? storefront.products : [])
    .flatMap((product) => Array.isArray(product?.variants) ? product.variants.map((variant) => ({
      productId: String(variant.product_id ?? product.id),
      variationId: String(variant.id),
      quantity: variant.inventory_quantity == null ? null : Number(variant.inventory_quantity),
    })) : []);
  const result = compareInventoryParity(sourceRows, storefrontRows);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], "file://").href) {
  main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
}
