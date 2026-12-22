import test from "node:test";
import assert from "node:assert/strict";
import {
  cacheAsideResponse,
  edgeCacheRequest,
  invalidateEdgeCache,
  writeThroughResponse,
  type EdgeCacheStore,
} from "./edge-cache.ts";

function response(body: string, cacheControl = "public, max-age=30"): Response {
  return new Response(body, { headers: { "Cache-Control": cacheControl } });
}

test("cache-aside returns the edge hit and avoids a second origin read", async () => {
  const values = new Map<string, Response>();
  let loads = 0;
  const cache: EdgeCacheStore = {
    async match(request) { return values.get(request.url)?.clone(); },
    async put(request, value) { values.set(request.url, value.clone()); },
    async delete(request) { return values.delete(request.url); },
  };
  const key = edgeCacheRequest("tenant:home");
  const first = await cacheAsideResponse(cache, key, async () => {
    loads += 1;
    return response("origin");
  });
  const second = await cacheAsideResponse(cache, key, async () => {
    loads += 1;
    return response("unexpected");
  });
  assert.equal(await first.text(), "origin");
  assert.equal(await second.text(), "origin");
  assert.equal(loads, 1);
});

test("cache-aside does not retain private responses and invalidation is best effort", async () => {
  const values = new Map<string, Response>();
  const cache: EdgeCacheStore = {
    async match(request) { return values.get(request.url)?.clone(); },
    async put(request, value) { values.set(request.url, value.clone()); },
    async delete(request) { return values.delete(request.url); },
  };
  const key = edgeCacheRequest("tenant:private");
  await cacheAsideResponse(cache, key, async () => response("private", "private, no-store"));
  assert.equal(values.size, 0);
  await cacheAsideResponse(cache, key, async () => response("public"));
  await invalidateEdgeCache(cache, key);
  assert.equal(values.size, 0);
});

test("cache-aside retains explicitly public not-found responses", async () => {
  const values = new Map<string, Response>();
  const cache: EdgeCacheStore = {
    async match(request) { return values.get(request.url)?.clone(); },
    async put(request, value) { values.set(request.url, value.clone()); },
    async delete(request) { return values.delete(request.url); },
  };
  const key = edgeCacheRequest("tenant:missing-cms-page");
  const first = await cacheAsideResponse(cache, key, async () => new Response("missing", {
    status: 404,
    headers: { "Cache-Control": "public, max-age=5, s-maxage=10" },
  }));
  const second = await cacheAsideResponse(cache, key, async () => new Response("unexpected", { status: 404 }));
  assert.equal(first.status, 404);
  assert.equal(await second.text(), "missing");
  assert.equal(values.size, 1);
});

test("write-through mirrors a successful durable response after the command write", async () => {
  const values = new Map<string, Response>();
  const cache: EdgeCacheStore = {
    async match(request) { return values.get(request.url)?.clone(); },
    async put(request, value) { values.set(request.url, value.clone()); },
    async delete(request) { return values.delete(request.url); },
  };
  const key = edgeCacheRequest("public-read:org:/storefront/public-metadata");
  const response = await writeThroughResponse(
    cache,
    key,
    new Response(JSON.stringify({ data: { storeName: "Store" } }), {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }),
  );
  assert.equal(response.status, 200);
  assert.equal(await (await cache.match(key))?.text(), JSON.stringify({ data: { storeName: "Store" } }));
  assert.match((await cache.match(key))?.headers.get("Cache-Control") ?? "", /public/);
});
