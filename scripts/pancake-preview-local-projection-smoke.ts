import dotenv from "dotenv";
import process from "node:process";
import { createWorkerDatabaseClient } from "../workers/backend/src/database.ts";
import { handlePancakeStorefrontCatalogRequest, processPancakeCatalogReconcile } from "../workers/backend/src/pancake-catalog.ts";

dotenv.config({ path: process.env.UVS_PREVIEW_SMOKE_ENV_FILE || ".env.local", override: false });

const prefix = String(process.env.UVS_PREVIEW_SMOKE_PREFIX || "").trim();
const expected = process.env.UVS_PREVIEW_SMOKE_EXPECT === "absent" ? "absent" : "present";
const productCount = Number(process.env.UVS_PREVIEW_SMOKE_PRODUCT_COUNT || 25);
const variationsPerProduct = Number(process.env.UVS_PREVIEW_SMOKE_VARIATIONS_PER_PRODUCT || 2);
const variationCount = productCount * variationsPerProduct;
const env = {
  APP_ENV: "dev",
  UVS_E2E_LOCAL: "1",
  UVS_STRESS_PROFILE: "sandbox-mutation",
  DEFAULT_ORGANIZATION_ID: "uvs-preview",
  PANCAKE_SHOP_ID: "1943092442",
  PANCAKE_POS_API_KEY: process.env.PANCAKE_POS_API_KEY,
  PANCAKE_POS_API_URL: process.env.PANCAKE_POS_API_URL,
  APP_DB_URL: process.env.APP_DB_URL,
};

if (!prefix) throw new Error("preview_local_projection_prefix_required");
if (!env.APP_DB_URL) throw new Error("preview_local_projection_database_required");
if (!env.PANCAKE_POS_API_KEY) throw new Error("preview_local_projection_pancake_key_required");
if (process.env.APP_ENV && process.env.APP_ENV !== "dev") throw new Error("preview_local_projection_requires_dev_runtime");
if (process.env.DEFAULT_ORGANIZATION_ID && process.env.DEFAULT_ORGANIZATION_ID !== "uvs-preview") throw new Error("preview_local_projection_requires_preview_tenant");
if (process.env.PANCAKE_SHOP_ID && process.env.PANCAKE_SHOP_ID !== "1943092442") throw new Error("preview_local_projection_requires_preview_shop");

async function main(): Promise<void> {
  const database = createWorkerDatabaseClient(env);
  try {
  let ran = false;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const binding = await database.query<{ reconcile_status: string | null; reconcile_cursor: string | null }>(
      "SELECT reconcile_status,reconcile_cursor FROM public.pancake_catalog_shop_bindings WHERE organization_id=$1 AND shop_id=$2 AND enabled=true",
      [env.DEFAULT_ORGANIZATION_ID, env.PANCAKE_SHOP_ID],
    );
    if (!binding.rows[0]) throw new Error("preview_local_projection_binding_missing");
    if (ran && binding.rows[0].reconcile_status === "completed" && !binding.rows[0].reconcile_cursor) break;
    await processPancakeCatalogReconcile(env, database, {
      id: `local-preview-smoke-${attempt}`,
      name: "pancake-catalog-reconcile.v1",
      payload: { organizationId: env.DEFAULT_ORGANIZATION_ID, shopId: env.PANCAKE_SHOP_ID, limit: 100 },
      attempt: 0,
      createdAt: new Date().toISOString(),
    });
    ran = true;
  }

  const response = await handlePancakeStorefrontCatalogRequest(
    new Request(`http://127.0.0.1/store/pancake/catalog?limit=100&q=${encodeURIComponent(prefix)}`),
    database,
    env,
  );
  const body = await response.json() as { products?: Array<{ title?: string; name?: string; variants?: Array<{ inventory_quantity?: number }> }> };
  const products = (body.products || []).filter((product) => String(product.title || product.name || "").startsWith(prefix));
  const variants = products.flatMap((product) => product.variants || []);
  if (expected === "present") {
    if (response.status !== 200 || products.length !== productCount || variants.length !== variationCount || !variants.every((variant) => Number(variant.inventory_quantity) === 7)) {
      const diagnostics = await database.query("SELECT pancake_product_id,pancake_variation_id,name,remain_quantity,availability,purchase_mapping,available FROM public.pancake_catalog_variation_projection WHERE organization_id=$1 AND name ILIKE $2 ORDER BY name,pancake_variation_id", [env.DEFAULT_ORGANIZATION_ID, `${prefix}%`]);
      throw new Error(JSON.stringify({
        error: "local_storefront_projection_mismatch",
        responseStatus: response.status,
        products: products.length,
        variants: variants.length,
        quantityValues: [...new Set(variants.map((variant) => variant.inventory_quantity))],
        projectionProducts: new Set(diagnostics.rows.map((row) => String(row.pancake_product_id))).size,
        projectionVariations: diagnostics.rows.length,
        projectionQuantityValues: [...new Set(diagnostics.rows.map((row) => row.remain_quantity))],
        sample: diagnostics.rows.slice(0, 5),
      }));
    }
  } else if (products.length !== 0) {
    throw new Error(JSON.stringify({ error: "local_storefront_cleanup_mismatch", remainingProducts: products.length, remainingVariants: variants.length }));
  }
  console.log(JSON.stringify({ ok: true, mode: "local_projection", expected, responseStatus: response.status, products: products.length, variants: variants.length, quantities: variants.map((variant) => variant.inventory_quantity) }));
  } finally {
    await database.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
