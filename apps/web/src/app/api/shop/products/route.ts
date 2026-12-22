import { NextResponse } from "next/server";
import { storefrontProductSlugSchema } from "@universal-music-store/validation";
import { fetchProductsPage } from "@/lib/catalog-worker-fetch";
import { shopProductsResponseSchema } from "@/lib/admin-api-contracts";
import {
  getRequestIp,
  rateLimitFixedWindow,
} from "@/lib/storefront-api-rate-limit";

const MAX_PRODUCTS_PER_REQUEST = 50;

function errorResponse(error: string, status: number, retryAfter?: number) {
  return NextResponse.json(
    { error },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        ...(retryAfter == null ? {} : { "Retry-After": String(retryAfter) }),
      },
    },
  );
}

/** Return only the public catalog fields needed to refresh checkout lines. */
function toCheckoutProduct(product: {
  slug: string;
  name: string;
  images: Array<{ imageUrl?: string }>;
  variants: Array<{ id: string; price: number; currencyCode?: string }>;
}) {
  return {
    slug: product.slug,
    name: product.name,
    thumbnail: product.images[0]?.imageUrl ?? null,
    images: product.images.map((image) => ({ imageUrl: image.imageUrl })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      price: variant.price,
      ...(variant.currencyCode ? { currencyCode: variant.currencyCode } : {}),
    })),
  };
}

export async function GET(req: Request) {
  const ip = getRequestIp(req);
  const rl = await rateLimitFixedWindow(`shop-products:${ip}`, 90, 60_000);
  if (!rl.ok) return errorResponse("Too many requests", 429, rl.retryAfterSec);

  const rawSlugs = new URL(req.url).searchParams.getAll("slug");
  if (rawSlugs.length === 0 || rawSlugs.length > MAX_PRODUCTS_PER_REQUEST) {
    return errorResponse("Invalid or missing product slugs", 400);
  }

  const slugs = [...new Set(rawSlugs.map((slug) => slug.trim().toLowerCase()))];
  if (slugs.length === 0 || slugs.some((slug) => !storefrontProductSlugSchema.safeParse(slug).success)) {
    return errorResponse("Invalid or missing product slugs", 400);
  }

  const result = await fetchProductsPage(slugs.length, {
    handles: slugs,
    includeCount: false,
  });
  if (result.kind !== "ok") return errorResponse("Service unavailable", 503);

  const requested = new Set(slugs);
  const payload = shopProductsResponseSchema.parse({
    products: result.products
      .filter((product) => requested.has(product.slug.trim().toLowerCase()))
      .map(toCheckoutProduct),
  });
  return NextResponse.json(
    payload,
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Vary": "Accept-Encoding",
      },
    },
  );
}
