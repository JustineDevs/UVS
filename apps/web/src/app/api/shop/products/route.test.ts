import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "./route";

test("batch product lookup uses one published catalog request and returns only checkout fields", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousDisableRemoteRateLimit = process.env.UVS_DISABLE_REMOTE_RATE_LIMIT;
  const originalFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  process.env.UVS_DISABLE_REMOTE_RATE_LIMIT = "1";
  const requests: string[] = [];
  globalThis.fetch = (async (input) => {
    requests.push(String(input));
    return Response.json({
      products: [
        {
          id: "product-a",
          handle: "guitar-a",
          title: "Guitar A",
          variants: [{ id: "variant-a", prices: [{ amount: 299100, currency_code: "PHP" }] }],
          images: [{ id: "image-a", url: "https://cdn.test/a.jpg" }],
        },
        {
          id: "product-b",
          handle: "guitar-b",
          title: "Guitar B",
          variants: [{ id: "variant-b", prices: [{ amount: 199100, currency_code: "PHP" }] }],
          images: [{ id: "image-b", url: "https://cdn.test/b.jpg" }],
        },
      ],
    });
  }) as typeof fetch;

  try {
    const response = await GET(
      new Request("https://shop.test/api/shop/products?slug=guitar-a&slug=guitar-b", {
        headers: { "x-forwarded-for": "198.51.100.20" },
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      products: [
        {
          slug: "guitar-a",
          name: "Guitar A",
          thumbnail: "https://cdn.test/a.jpg",
          images: [{ imageUrl: "https://cdn.test/a.jpg" }],
          variants: [{ id: "variant-a", price: 299100, currencyCode: "PHP" }],
        },
        {
          slug: "guitar-b",
          name: "Guitar B",
          thumbnail: "https://cdn.test/b.jpg",
          images: [{ imageUrl: "https://cdn.test/b.jpg" }],
          variants: [{ id: "variant-b", price: 199100, currencyCode: "PHP" }],
        },
      ],
    });
    assert.deepEqual(requests, [
      "https://worker.test/store/pancake/catalog?limit=2&offset=0&handles=guitar-a%2Cguitar-b&includeCount=0",
    ]);
  } finally {
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
    if (previousDisableRemoteRateLimit === undefined) delete process.env.UVS_DISABLE_REMOTE_RATE_LIMIT;
    else process.env.UVS_DISABLE_REMOTE_RATE_LIMIT = previousDisableRemoteRateLimit;
    globalThis.fetch = originalFetch;
  }
});

test("batch product lookup rejects more than fifty slugs before touching the catalog", async () => {
  const previousDisableRemoteRateLimit = process.env.UVS_DISABLE_REMOTE_RATE_LIMIT;
  const originalFetch = globalThis.fetch;
  process.env.UVS_DISABLE_REMOTE_RATE_LIMIT = "1";
  let called = false;
  globalThis.fetch = (async () => {
    called = true;
    return Response.json({ products: [] });
  }) as typeof fetch;
  try {
    const query = Array.from({ length: 51 }, (_, index) => `slug=p-${index}`).join("&");
    const response = await GET(new Request(`https://shop.test/api/shop/products?${query}`));
    assert.equal(response.status, 400);
    assert.equal(called, false);
  } finally {
    if (previousDisableRemoteRateLimit === undefined) delete process.env.UVS_DISABLE_REMOTE_RATE_LIMIT;
    else process.env.UVS_DISABLE_REMOTE_RATE_LIMIT = previousDisableRemoteRateLimit;
    globalThis.fetch = originalFetch;
  }
});
