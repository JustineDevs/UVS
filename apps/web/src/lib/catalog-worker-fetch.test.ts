import assert from "node:assert/strict";
import test from "node:test";
import {
  fetchCategorySummaries,
  fetchFeaturedProducts,
  fetchProductBySlug,
  fetchRelatedProducts,
  fetchWorkerProducts,
  fetchProductsPage,
  fetchProductSlugsForSitemap,
  fetchProductSlugsForSitemapResult,
  fetchVariantFacets,
  mapWorkerCatalogProduct,
  sortImageAvailableFirst,
} from "./catalog-worker-fetch";

test("maps a valid Worker product into the storefront product contract", () => {
  const product = mapWorkerCatalogProduct({
    id: "prod_1",
    title: "Studio Guitar",
    handle: "studio-guitar",
    description: "A test product",
    variants: [
      {
        id: "variant_1",
        title: "Natural",
        calculated_price: { calculated_amount: 129900 },
      },
    ],
  });

  assert.equal(product?.id, "prod_1");
  assert.equal(product?.slug, "studio-guitar");
  assert.equal(product?.variants[0]?.id, "variant_1");
});

test("uses POS metadata images when the Worker omits top-level image rows", () => {
  const product = mapWorkerCatalogProduct({
    id: "prod_with_metadata_image",
    title: "Metadata Guitar",
    handle: "metadata-guitar",
    metadata: {
      images: ["https://cdn.test/metadata-guitar.jpg"],
    },
    variants: [{ id: "variant_1" }],
  });

  assert.equal(
    product?.images[0]?.imageUrl,
    "https://cdn.test/metadata-guitar.jpg",
  );
});

test("puts products without photos after products with photos", () => {
  const noPhoto = mapWorkerCatalogProduct({ id: "no-photo", title: "V-No Photo EA", handle: "no-photo", variants: [{ id: "v1" }] });
  const withPhoto = mapWorkerCatalogProduct({ id: "with-photo", title: "V-With Photo EA", handle: "with-photo", images: ["https://cdn.test/with-photo.jpg"], variants: [{ id: "v2" }] });
  assert.ok(noPhoto);
  assert.ok(withPhoto);
  assert.deepEqual([noPhoto, withPhoto].sort(sortImageAvailableFirst).map((product) => product?.slug), ["with-photo", "no-photo"]);
});

test("can skip the catalog total for product-only reads", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  let requestUrl = "";
  globalThis.fetch = async (input) => {
    requestUrl = String(input);
    return new Response(JSON.stringify({ products: [], count: 0 }), { status: 200 });
  };

  try {
    const result = await fetchProductsPage(6, { includeCount: false });
    assert.equal(result.kind, "ok");
    assert.match(requestUrl, /includeCount=0/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("does not fall back to a retired commerce runtime when Worker URL is absent", async () => {
  const previousApiUrl = process.env.API_URL;
  process.env.API_URL = "";

  try {
    const page = await fetchProductsPage(12);
    const product = await fetchProductBySlug("studio-guitar");

    assert.equal(page.kind, "misconfigured");
    assert.match(page.detail, /API_URL/);
    assert.equal(product.kind, "misconfigured");
    assert.match(product.detail, /API_URL/);
  } finally {
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("rejects a Worker product whose handle does not match the requested PDP slug", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        product: {
          id: "prod_wrong",
          title: "Wrong product",
          handle: "different-product",
          variants: [
            {
              id: "variant_wrong",
              calculated_price: { calculated_amount: 129900 },
            },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );

  try {
    const result = await fetchProductBySlug("requested-product");
    assert.equal(result.kind, "not_found");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("coalesces concurrent product detail reads without retaining the result", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(JSON.stringify({
      product: {
        id: "prod_1",
        title: "Concurrent Guitar",
        handle: "concurrent-guitar",
        variants: [{ id: "variant_1", calculated_price: { calculated_amount: 129900 } }],
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const [first, second] = await Promise.all([
      fetchProductBySlug("Concurrent-Guitar"),
      fetchProductBySlug(" concurrent-guitar "),
    ]);
    assert.equal(requests, 1);
    assert.equal(first.kind, "ok");
    assert.equal(second.kind, "ok");

    await fetchProductBySlug("concurrent-guitar");
    assert.equal(requests, 2);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("resolves a public handle through the catalog index when the detail endpoint requires the product id", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    requests.push(url);
    if (new URL(url).pathname.endsWith("/products/public-guitar")) {
      return new Response(JSON.stringify({ error: "product_not_found" }), {
        status: 404,
      });
    }
    if (url.includes("/catalog?")) {
      return new Response(
        JSON.stringify({
          products: [
            {
              id: "prod_1",
              title: "Public Guitar",
              handle: "public-guitar",
              variants: [
                {
                  id: "variant_1",
                  calculated_price: { calculated_amount: 129900 },
                },
              ],
            },
          ],
          count: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        product: {
          id: "prod_1",
          title: "Public Guitar",
          handle: "public-guitar",
          variants: [
            {
              id: "variant_1",
              calculated_price: { calculated_amount: 129900 },
            },
          ],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const result = await fetchProductBySlug("public-guitar");
    assert.equal(result.kind, "ok");
    if (result.kind === "ok") assert.equal(result.product.id, "prod_1");
    assert.deepEqual(requests, [
      "https://worker.test/store/pancake/products/public-guitar",
      "https://worker.test/store/pancake/catalog?limit=1&offset=0&handles=public-guitar",
      "https://worker.test/store/pancake/products/prod_1",
    ]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("forwards every server-side catalog filter to the Worker", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  let requestUrl = "";
  globalThis.fetch = async (input) => {
    requestUrl = String(input);
    return new Response(JSON.stringify({ products: [], count: 0 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const result = await fetchWorkerProducts(20, {
      handles: [" Piano-P1 ", "GUITAR-P2", " ", "x".repeat(161)],
      names: [" V-Black EA ", "", "x".repeat(161)],
      category: "studio",
      type: "Electric",
      finish: "Natural",
      brand: "Yamaha",
      pickupConfig: "HSS",
      bodyWood: "Mahogany",
      condition: "New",
      skillLevel: "Beginner",
      shippingSpeed: "Express",
      minPrice: 1000,
      maxPrice: 5000,
      sort: "price_asc",
      q: "strat",
    });

    assert.equal(result.kind, "ok");
    const params = new URL(requestUrl).searchParams;
    assert.equal(params.get("category"), "studio");
    assert.equal(params.get("limit"), "20");
    assert.equal(params.get("handles"), "piano-p1,guitar-p2");
    assert.deepEqual(JSON.parse(params.get("names") ?? "[]"), ["V-Black EA"]);
    assert.equal(params.get("type"), "Electric");
    assert.equal(params.get("finish"), "Natural");
    assert.equal(params.get("brand"), "Yamaha");
    assert.equal(params.get("pickupConfig"), "HSS");
    assert.equal(params.get("bodyWood"), "Mahogany");
    assert.equal(params.get("condition"), "New");
    assert.equal(params.get("skillLevel"), "Beginner");
    assert.equal(params.get("shippingSpeed"), "Express");
    assert.equal(params.get("sort"), "price_asc");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("uses the published projection when a storefront read has bounded revalidation", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  let requestUrl = "";
  globalThis.fetch = async (input) => {
    requestUrl = String(input);
    return new Response(JSON.stringify({ products: [], count: 0 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const result = await fetchWorkerProducts(24, { revalidate: 30 });
    assert.equal(result.kind, "ok");
    assert.equal(new URL(requestUrl).searchParams.has("fresh"), false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("uses bounded catalog pages when building product sitemap slugs", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    const offset = new URL(String(input)).searchParams.get("offset");
    return new Response(
      JSON.stringify({
        products: [
          {
            id: offset === "0" ? "prod_1" : "prod_2",
            title: offset === "0" ? "Studio Guitar" : "Stage Piano",
            handle: offset === "0" ? "studio-guitar" : "stage-piano",
            metadata: { provider_payload: "x".repeat(100_000) },
            variants: [{ id: offset === "0" ? "variant_1" : "variant_2" }],
          },
        ],
        count: 2,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const slugs = await fetchProductSlugsForSitemap(10);
    assert.deepEqual(slugs, ["studio-guitar", "stage-piano"]);
    assert.equal(new URL(requests[0] ?? "https://worker.test").searchParams.get("limit"), "100");
    assert.equal(new URL(requests[0] ?? "https://worker.test").searchParams.get("projection"), "slugs");
    assert.equal(new URL(requests[1] ?? "https://worker.test").searchParams.get("offset"), "100");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("keeps sitemap catalog failures distinct from a genuinely empty catalog", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  globalThis.fetch = async () => new Response("upstream unavailable", { status: 503 });

  try {
    const result = await fetchProductSlugsForSitemapResult(10);
    assert.equal(result.kind, "service_error");
    assert.match(result.message, /503/);
    assert.deepEqual(await fetchProductSlugsForSitemap(10), []);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("does not turn an oversized Worker response into a healthy empty catalog", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ products: [] }), {
      status: 200,
      headers: { "content-length": String(1_048_577) },
    });

  try {
    const result = await fetchWorkerProducts(20, {});
    assert.equal(result.kind, "service_error");
    assert.match(result.message, /invalid or oversized/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("uses the published projection for featured catalog reads by default", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    return new Response(
      JSON.stringify({
        products: [
          {
            id: "prod_1",
            title: "Studio Guitar",
            handle: "studio-guitar",
            images: [{ url: "https://cdn.test/fresh.jpg" }],
            variants: [{ id: "variant_1", calculated_price: { calculated_amount: 129900 } }],
            metadata: { category: "guitars" },
          },
        ],
        count: 1,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const result = await fetchFeaturedProducts(1);
    assert.equal(result.kind, "ok");
    assert.equal(result.products.length, 1);
    assert.deepEqual(requests, [
      "https://worker.test/store/pancake/catalog?limit=24&offset=0&sort=newest&includeCount=0",
    ]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("falls back to available preview products when no guitar taxonomy matches", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  globalThis.fetch = async () => new Response(
    JSON.stringify({
      products: [{
        id: "fixture_1",
        title: "Preview smoke fixture",
        handle: "preview-smoke-fixture",
        images: [{ url: "https://cdn.test/fixture.jpg" }],
        variants: [{ id: "fixture_variant", calculated_price: { calculated_amount: 129900 } }],
      }],
      count: 1,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

  try {
    const result = await fetchFeaturedProducts(1);
    assert.equal(result.kind, "ok");
    assert.deepEqual(result.products.map((product) => product.slug), ["preview-smoke-fixture"]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("can skip category fallback when the caller already owns the category read", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    return new Response(JSON.stringify({ products: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const result = await fetchRelatedProducts({
      id: "current",
      slug: "current",
      name: "Current",
      category: "guitars",
      relatedHandles: [],
    } as unknown as Parameters<typeof fetchRelatedProducts>[0], 4, { fallbackCategory: false });
    assert.deepEqual(result, { kind: "ok", products: [] });
    assert.deepEqual(requests, []);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("refreshes featured catalog images only when explicitly requested", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    return new Response(
      JSON.stringify({
        products: [{
          id: "prod_1",
          title: "Studio Guitar",
          handle: "studio-guitar",
          images: [{ url: "https://cdn.test/fresh.jpg" }],
          variants: [{ id: "variant_1", calculated_price: { calculated_amount: 129900 } }],
          metadata: { category: "guitars" },
        }],
        count: 1,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const result = await fetchFeaturedProducts(1, { fresh: true });
    assert.equal(result.kind, "ok");
    assert.deepEqual(requests, [
      "https://worker.test/store/pancake/catalog?limit=24&offset=0&sort=newest&fresh=1&includeCount=0",
    ]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("maps category summaries and variant facets through the shared catalog cache boundary", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    if (String(input).includes("/categories")) {
      return new Response(
        JSON.stringify({
          categories: [
            { id: "guitars", handle: "guitars", category: "Guitars", count: "4" },
            { id: "invalid" },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        facets: { brands: [" Yamaha ", "Yamaha", null, ""] },
        quality: { rawProducts: 4, mappedProducts: 3 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const categories = await fetchCategorySummaries(0);
    const facets = await fetchVariantFacets("Guitars", 0);
    assert.equal(categories.kind, "ok");
    if (categories.kind === "ok") {
      assert.deepEqual(categories.summaries, [
        { id: "guitars", handle: "guitars", category: "Guitars", count: 4, parentId: null },
      ]);
    }
    assert.equal(facets.kind, "ok");
    if (facets.kind === "ok") {
      assert.deepEqual(facets.facets.brands, ["Yamaha"]);
      assert.equal(facets.quality.rawProducts, 4);
      assert.equal(facets.quality.mappedProducts, 3);
    }
    assert.deepEqual(requests, [
      "https://worker.test/store/pancake/catalog/categories",
      "https://worker.test/store/pancake/catalog/facets?category=Guitars",
    ]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("coalesces concurrent category and facet reads without retaining completed requests", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  let requests = 0;
  globalThis.fetch = async (input) => {
    requests += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (String(input).includes("/categories")) {
      return new Response(JSON.stringify({ categories: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ facets: {}, quality: {} }), { status: 200 });
  };

  try {
    const [firstCategories, secondCategories] = await Promise.all([
      fetchCategorySummaries(0),
      fetchCategorySummaries(0),
    ]);
    const [firstFacets, secondFacets] = await Promise.all([
      fetchVariantFacets("Guitars", 0),
      fetchVariantFacets("Guitars", 0),
    ]);
    assert.equal(firstCategories.kind, "ok");
    assert.equal(secondCategories.kind, "ok");
    assert.equal(firstFacets.kind, "ok");
    assert.equal(secondFacets.kind, "ok");
    assert.equal(requests, 2);

    await fetchCategorySummaries(0);
    await fetchVariantFacets("Guitars", 0);
    assert.equal(requests, 4);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("recovers guitar listings when the POS category filter is unavailable", async () => {
  const previousApiUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    if (requests.length === 1)
      return new Response(
        JSON.stringify({ error: "pancake_catalog_unavailable" }),
        { status: 503 },
      );
    return new Response(
      JSON.stringify({
        products: [
          {
            id: "capo",
            title: "CAPO SKULL SILICON",
            handle: "capo",
            variants: [{ id: "capo-v" }],
          },
          {
            id: "guitar",
            title: "V-Black EA",
            handle: "guitar",
            metadata: { category: "studio" },
            variants: [{ id: "guitar-v" }],
          },
        ],
        count: 2,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const result = await fetchWorkerProducts(10, {
      category: "studio",
      sort: "newest",
    });
    assert.equal(result.kind, "ok");
    assert.deepEqual(
      result.products.map((product) => product.name),
      ["V-Black EA"],
    );
    assert.equal(result.total, 1);
    assert.match(requests[0], /category=studio/);
    assert.doesNotMatch(requests[1], /category=/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousApiUrl;
  }
});

test("maps variant metadata over product metadata for instrument filters", () => {
  const product = mapWorkerCatalogProduct({
    id: "prod_2",
    title: "Metadata Guitar",
    handle: "metadata-guitar",
    metadata: { brand: "Yamaha", condition: "Used" },
    variants: [
      {
        id: "variant_2",
        metadata: { condition: "New", pickup_config: "HSS" },
        calculated_price: { calculated_amount: 129900, currency_code: "php" },
      },
    ],
  });

  assert.equal(product?.variants[0]?.condition, "New");
  assert.equal(product?.variants[0]?.pickupConfig, "HSS");
});

test("maps POS merchandising attributes and best-seller metadata into the storefront contract", () => {
  const product = mapWorkerCatalogProduct({
    id: "pos-1",
    title: "Venus Electric Acoustic Guitar",
    handle: "venus-electric-acoustic-guitar-pos-1",
    categories: [{ id: "guitars", name: "Guitars", handle: "guitars" }],
    metadata: {
      tags: ["Best seller", "Electric acoustic"],
      product: {
        product_attributes: [
          { name: "Action", value: "Low action" },
          { key: "Truss rod", val: "With truss rod" },
        ],
      },
      best_seller: true,
    },
    variants: [
      {
        id: "pos-variant-1",
        inventory_quantity: 4,
        calculated_price: { calculated_amount: 2991, currency_code: "PHP" },
      },
    ],
  });

  assert.deepEqual(product?.attributes, [
    { name: "Action", value: "Low action" },
    { name: "Truss rod", value: "With truss rod" },
  ]);
  assert.equal(product?.isBestSeller, true);
  assert.deepEqual(product?.tags, ["Best seller", "Electric acoustic"]);
  assert.equal(product?.category, "Guitars");
});

test("keeps variants sellable when the Worker serializes inventory as a numeric string", () => {
  const product = mapWorkerCatalogProduct({
    id: "pos-string-inventory",
    title: "String Inventory Guitar",
    handle: "string-inventory-guitar",
    variants: [
      {
        id: "pos-string-variant",
        inventory_quantity: "4",
        calculated_price: { calculated_amount: 2991, currency_code: "PHP" },
      },
    ],
  });

  assert.equal(product?.variants.length, 1);
  assert.equal(product?.variants[0]?.inventoryQuantity, 4);
  assert.equal(product?.variants[0]?.isActive, true);
});
