import { minorUnitDivisor } from "@/lib/catalog-money";
import { readResponseJson } from "@/lib/read-response-json";
import { catalogDefaultVariantResponseSchema } from "@/lib/admin-api-contracts";
import { workerApiBaseUrl } from "@/lib/worker-api-url";

export const dynamic = "force-dynamic";

function resolveVariantErrorStatus(message: string): number {
  const m = message.toLowerCase();
  if (
    m.includes("not found") ||
    m.includes("no product") ||
    m.includes("has no variants") ||
    m.includes("variant not found")
  ) {
    return 404;
  }
  if (
    m.includes("publishable api key") ||
    m.includes("publishable key") ||
    m.includes("store publishable api key") ||
    m.includes("not configured")
  ) {
    return 503;
  }
  return 502;
}

/**
 * Returns the default (first active) variant id for a product.
 * Used by storefront "Add to bag" controls to resolve the variant without
 * navigating to the product detail page.
 *
 * Query params (at least one required):
 *   ?productId=<Pancake product id>
 *   ?slug=<product handle/slug>
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId")?.trim();
  const slug = url.searchParams.get("slug")?.trim();

  if (!productId && !slug) {
    return Response.json({ error: "productId or slug required" }, { status: 400 });
  }

  try {
    const baseUrl = workerApiBaseUrl();
    if (!baseUrl) throw new Error("worker_api_not_configured");
    const endpoint = productId
      ? `${baseUrl}/store/pancake/catalog?id=${encodeURIComponent(productId)}&limit=1`
      : `${baseUrl}/store/pancake/products/${encodeURIComponent(slug ?? "")}`;
    const response = await fetch(endpoint, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (response.status === 404) {
      return Response.json({ error: "Product not found or has no variants" }, { status: 404 });
    }
    if (!response.ok) throw new Error(`worker_catalog_${response.status}`);
    const payload = await readResponseJson<{
      product?: { title?: string | null; thumbnail?: string | null; variants?: unknown[] };
      products?: Array<{ title?: string | null; thumbnail?: string | null; variants?: unknown[] }>;
    }>(response, {});
    const variants = (payload.product?.variants ?? payload.products?.[0]?.variants ?? [])
      .filter((variant): variant is {
        id: string;
        sku?: string | null;
        prices?: Array<{ amount?: number | string | null; currency_code?: string | null; price_minor_unit_scale?: number | null }>;
        calculated_price?: { calculated_amount?: number | null; currency_code?: string | null } | null;
      } => Boolean(variant && typeof variant === "object" && typeof (variant as { id?: unknown }).id === "string"));

    if (!variants.length) {
      return Response.json({ error: "Product not found or has no variants" }, { status: 404 });
    }

    // The worker projection already excludes unmapped or unavailable variations.
    const chosen = variants[0];
    const price = chosen.prices?.[0];
    const amount = price?.amount ?? chosen.calculated_price?.calculated_amount;
    const currency = price?.currency_code ?? chosen.calculated_price?.currency_code ?? "PHP";
    const scale = Number.isInteger(price?.price_minor_unit_scale)
      ? Number(price?.price_minor_unit_scale)
      : null;
    const product = payload.product ?? payload.products?.[0];
    return Response.json(catalogDefaultVariantResponseSchema.parse({
      variantId: chosen.id,
      sku: chosen.sku ?? "",
      price:
        typeof amount === "number" && Number.isFinite(amount)
          ? amount / (scale === 0 ? 1 : minorUnitDivisor(currency))
          : typeof amount === "string" && /^\d+(?:\.\d+)?$/.test(amount)
            ? Number(amount)
            : null,
      currency,
      productName: product?.title?.trim() || undefined,
      imageUrl: product?.thumbnail?.trim() || null,
    }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to resolve variant";
    return Response.json(
      { error: "Unable to resolve product variant" },
      { status: resolveVariantErrorStatus(msg) },
    );
  }
}
