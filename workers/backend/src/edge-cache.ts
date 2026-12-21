export type EdgeCacheRequest = {
  url: string;
};

export interface EdgeCacheStore {
  match(request: EdgeCacheRequest): Promise<Response | undefined | null>;
  put(request: EdgeCacheRequest, response: Response): Promise<void>;
  delete(request: EdgeCacheRequest): Promise<boolean>;
}

type CacheApi = {
  default?: EdgeCacheStore;
};

/** Uses the Worker edge cache when deployed; local Node/Wrangler safely falls back to DB reads. */
export function getWorkerEdgeCache(): EdgeCacheStore | null {
  const cacheApi = (globalThis as typeof globalThis & { caches?: CacheApi }).caches;
  return cacheApi?.default ?? null;
}

export function edgeCacheRequest(key: string): EdgeCacheRequest {
  return { url: `https://edge-cache.invalid/uvs/${encodeURIComponent(key)}` };
}

export async function cacheAsideResponse(
  cache: EdgeCacheStore | null,
  request: EdgeCacheRequest,
  loader: () => Promise<Response>,
): Promise<Response> {
  if (!cache) return loader();
  try {
    const hit = await cache.match(request);
    if (hit) return hit;
  } catch {
    // Cache is an optimization. A cache outage must not make public reads fail.
  }

  const response = await loader();
  if (response.ok && response.headers.get("Cache-Control")?.includes("public")) {
    try {
      await cache.put(request, response.clone());
    } catch {
      // Keep the database response authoritative when edge storage is unavailable.
    }
  }
  return response;
}

export async function invalidateEdgeCache(
  cache: EdgeCacheStore | null,
  request: EdgeCacheRequest,
): Promise<void> {
  if (!cache) return;
  try {
    await cache.delete(request);
  } catch {
    // Invalidation is best effort; short public TTLs provide bounded recovery.
  }
}

/**
 * Write-through helper for public projections: the caller must complete the
 * durable write first, then this helper mirrors the successful public result
 * into edge cache. Cache failure never changes command success.
 */
export async function writeThroughResponse(
  cache: EdgeCacheStore | null,
  request: EdgeCacheRequest,
  response: Response,
  cacheControl = "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
): Promise<Response> {
  if (cache && response.ok) {
    try {
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", cacheControl);
      await cache.put(request, new Response(await response.clone().arrayBuffer(), {
        status: response.status,
        statusText: response.statusText,
        headers,
      }));
    } catch {
      // The durable write already succeeded; cache failure is non-fatal.
    }
  }
  return response;
}
