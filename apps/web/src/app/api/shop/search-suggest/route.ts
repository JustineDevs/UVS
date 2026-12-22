import { NextResponse } from "next/server";
import {
  getRequestIp,
  rateLimitFixedWindow,
} from "@/lib/storefront-api-rate-limit";
import {
  rankSearchSuggestions,
  expandSearchQueries,
} from "@/lib/search-suggestion-ranking";
import { searchSuggestionsResponseSchema } from "@/lib/admin-api-contracts";
import { fetchProductsPage } from "@/lib/catalog-worker-fetch";
import { workerApiBaseUrl } from "@/lib/worker-api-url";

const SUGGESTION_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=5, s-maxage=60, stale-while-revalidate=300",
};

export async function GET(req: Request) {
  const ip = getRequestIp(req);
  const rl = await rateLimitFixedWindow(`search-suggest:${ip}`, 90, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { suggestions: [], error: "rate_limited", retryAfter: rl.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ suggestions: [] }, { headers: SUGGESTION_CACHE_HEADERS });
  }
  if (q.length > 100) {
    return NextResponse.json({ suggestions: [] }, { headers: SUGGESTION_CACHE_HEADERS });
  }
  if (!workerApiBaseUrl()) {
    return NextResponse.json(
      { suggestions: [], error: "catalog_unavailable" },
      { status: 503 },
    );
  }
  try {
    const suggestionsBySlug = new Map<string, {
      slug: string;
      name: string;
      minPrice: number;
      imageUrl?: string;
    }>();
    const results = await Promise.all(
      expandSearchQueries(q).map((searchQuery) => fetchProductsPage(24, { q: searchQuery, includeCount: false })),
    );
    for (const result of results) {
      if (result.kind !== "ok") throw new Error(result.kind === "service_error" ? result.message : result.detail);
      for (const product of result.products) {
        const prices = product.variants.map((variant) => variant.price).filter(Number.isFinite);
        const minPrice = prices.length ? Math.min(...prices) : null;
        if (minPrice === null) continue;
        suggestionsBySlug.set(product.slug, {
          slug: product.slug,
          name: product.name,
          minPrice,
          ...(product.images[0]?.imageUrl ? { imageUrl: product.images[0].imageUrl } : {}),
        });
      }
    }
    return NextResponse.json(
      searchSuggestionsResponseSchema.parse({ suggestions: rankSearchSuggestions([...suggestionsBySlug.values()], q).slice(0, 8) }),
      { headers: SUGGESTION_CACHE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { suggestions: [], error: "catalog_unavailable" },
      { status: 503 },
    );
  }
}
