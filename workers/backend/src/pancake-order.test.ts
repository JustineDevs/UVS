import assert from "node:assert/strict";
import test from "node:test";
import {
  createPancakeOrder,
  checkoutPaymentMethods,
  handlePancakeCheckoutPreviewRequest,
  handlePancakeOrderCreateRequest,
  createCheckoutQuoteFingerprint,
  evaluateShippingServiceability,
} from "./pancake-order.ts";

const input = {
  shopId: "430189493",
  billFullName: "Jane Doe",
  billPhoneNumber: "09171234567",
  billEmail: "jane@example.com",
  items: [
    {
      productId: "product-1",
      variationId: "variation-1",
      quantity: 2,
      retailPrice: 12999,
      discountEachProduct: 0,
      isDiscountPercent: false,
      isBonusProduct: false,
      isWholesale: false,
      oneTimeProduct: false,
    },
  ],
  shippingAddress: {
    address: "1 Main Street",
    fullName: "Jane Doe",
    phoneNumber: "09171234567",
    province: "Metro Manila",
    district: "Manila",
    commune: "Ermita",
    postCode: "1000",
    countryCode: "PH",
  },
  shippingFee: 0,
  totalDiscount: 0,
  isFreeShipping: true,
  status: 0,
  cash: 0,
  note: "",
  customId: "UVS-ORDER-1",
} as const;

test("creates a Webcake order with the documented order shape", async () => {
  let request: Request | undefined;
  const result = await createPancakeOrder(
    {
      APP_ENV: "production",
      DEFAULT_ORGANIZATION_ID: "uvs-production",
      PANCAKE_POS_API_KEY: "secret",
      PANCAKE_SHOP_ID: input.shopId,
      fetch: async (input, init) => {
        request = new Request(input, init);
        return new Response(
          JSON.stringify({
            id: 123,
            status: 0,
            status_name: "new",
            inserted_at: "2026-12-05T00:00:00Z",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    },
    input,
  );
  assert.equal(result.id, "123");
  assert.equal(result.statusName, "new");
  assert.equal(new URL(request!.url).searchParams.get("api_key"), "secret");
  const body = JSON.parse(await request!.text()) as Record<string, any>;
  assert.equal(body.shop_id, "430189493");
  assert.equal(body.items[0].variation_id, "variation-1");
  assert.equal(body.items[0].quantity, 2);
  assert.equal(body.shipping_address.country_code, "PH");
});

test("fails closed when the order has no items", async () => {
  await assert.rejects(
    () =>
      createPancakeOrder(
        { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", PANCAKE_POS_API_KEY: "secret", PANCAKE_SHOP_ID: input.shopId },
        { ...input, items: [] },
      ),
    /pancake_order_items_missing/,
  );
});

test("does not expose the API key in request headers or body", async () => {
  let request: Request | undefined;
  await createPancakeOrder(
    {
      APP_ENV: "production",
      DEFAULT_ORGANIZATION_ID: "uvs-production",
      PANCAKE_POS_API_KEY: "secret",
      PANCAKE_SHOP_ID: input.shopId,
      fetch: async (input, init) => {
        request = new Request(input, init);
        return new Response(JSON.stringify({ id: "order-1" }), { status: 200 });
      },
    },
    input,
  );
  assert.equal(request!.headers.get("authorization"), null);
  assert.equal((await request!.clone().text()).includes("secret"), false);
});

test("checkout preview validates Webcake variation stock and returns the canonical quote shape", async () => {
  const database = {
    async query<T extends Record<string, unknown>>() {
      return {
        rows: [
          {
            pancake_product_id: "p1",
            pancake_variation_id: "v1",
            price_major: "12999",
            currency_code: "PHP",
            remain_quantity: 4,
            availability: "available",
          },
        ] as unknown as T[],
        rowCount: 1,
};

test("checkout payment switches default on and honor explicit false values", () => {
  assert.deepEqual(checkoutPaymentMethods({}), { cod: true, qrph: true, card: true });
  assert.deepEqual(checkoutPaymentMethods({ PAYMENT_COD_ENABLED: "false", PAYMENT_CARD_ENABLED: "FALSE" }), { cod: false, qrph: true, card: false });
});

test("checkout preview rejects duplicate variation lines before quoting", async () => {
  const response = await handlePancakeCheckoutPreviewRequest(
    new Request("https://worker.test/store/pancake/checkout/preview", {
      method: "POST",
      body: JSON.stringify({
        lines: [{ variantId: "v1", quantity: 1 }, { variantId: "v1", quantity: 1 }],
        shippingAddress: input.shippingAddress,
      }),
    }),
    {
      async query<Row>() {
        return {
          rowCount: 1,
          rows: [{ reconcile_status: "completed", reconcile_completed_at: new Date().toISOString() }] as Row[],
        };
      },
      async end() {},
    },
    { DEFAULT_ORGANIZATION_ID: "org-1", PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true", PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Metro Manila" },
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "duplicate_variant_lines" });
});

test("shipping serviceability fails closed until POS rules are verified", () => {
  const address = input.shippingAddress;
  assert.deepEqual(
    evaluateShippingServiceability({ PANCAKE_ORDER_CREATION_ENABLED: "true" }, address),
    { serviceable: false, status: "unverified", reason: "shipping_rules_not_configured" },
  );
  assert.deepEqual(
    evaluateShippingServiceability(
      {
        PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
        PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Cavite, Metro Manila",
      },
      address,
    ),
    { serviceable: true, status: "verified", reason: null },
  );
  assert.deepEqual(
    evaluateShippingServiceability(
      {
        PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
        PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Cavite",
      },
      address,
    ),
    { serviceable: false, status: "unavailable", reason: "destination_not_serviced" },
  );
  assert.deepEqual(
    evaluateShippingServiceability(
      {
        PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
        PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Cavite,,Metro Manila",
      },
      address,
    ),
    { serviceable: false, status: "unverified", reason: "shipping_rules_not_configured" },
  );
  assert.deepEqual(
    evaluateShippingServiceability(
      {
        PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
        PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Cavite, cavite",
      },
      address,
    ),
    { serviceable: false, status: "unverified", reason: "shipping_rules_not_configured" },
  );
});
    },
  };
  const response = await handlePancakeCheckoutPreviewRequest(
    new Request("https://worker.test/store/checkout/preview", {
      method: "POST",
      body: JSON.stringify({
        lines: [{ variantId: "v1", quantity: 2 }],
        shippingAddress: {
          line1: "1 Main Street",
          barangay: "Ermita",
          city: "Manila",
          province: "Metro Manila",
          postalCode: "1000",
          country: "PH",
          fullName: "Jane Doe",
          phone: "09171234567",
        },
      }),
    }),
    database,
    {
      APP_ENV: "production",
      DEFAULT_ORGANIZATION_ID: "org-a",
      PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
      PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Metro Manila",
    },
  );
  assert.equal(response.status, 200);
  const payload = (await response.json()) as Record<string, unknown>;
  assert.equal(payload.total, 25998);
  assert.deepEqual(payload.variantIds, ["v1"]);
  assert.deepEqual(payload.productIds, ["p1"]);
  assert.match(String(payload.quoteFingerprint), /^[a-f0-9]{64}$/);
});

test("checkout order creates one Webcake order from the tenant projection", async () => {
  const queries: string[] = [];
  let sagaCreated = false;
  let sagaRequestHash = "";
  const database = {
    async query<T extends Record<string, unknown>>(
      sql: string,
      values: readonly unknown[] = [],
    ) {
      queries.push(sql);
      if (sql.includes("INSERT INTO public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as {
          rows: T[];
          rowCount: number;
        };
      if (sql.includes("UPDATE public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as {
          rows: T[];
          rowCount: number;
        };
      if (sql.includes("pancake_catalog_variation_projection"))
        return {
          rows: [
            {
              shop_id: "430189493",
              pancake_product_id: "p1",
              pancake_variation_id: "v1",
              price_major: "12999",
              remain_quantity: 4,
              availability: "available",
            },
          ] as unknown as T[],
          rowCount: 1,
        };
      if (sql.includes("FROM public.pancake_order_sagas"))
        return {
          rows: sagaCreated
            ? ([
                {
                  id: "00000000-0000-4000-8000-000000000001",
                  state: "accepted",
                  external_order_id: null,
                  external_status: null,
                  external_status_name: null,
                  request_hash: sagaRequestHash,
                },
              ] as unknown as T[])
            : [],
          rowCount: sagaCreated ? 1 : 0,
        };
      if (sql.includes("INSERT INTO public.pancake_order_sagas"))
        {
          sagaCreated = true;
          sagaRequestHash = String(values[2] ?? "");
        }
      return { rows: [], rowCount: 0 } as unknown as {
        rows: T[];
        rowCount: number;
      };
    },
  };
  let upstreamBody: Record<string, any> | undefined;
  const quoteFingerprint = await createCheckoutQuoteFingerprint({
    validLines: [{ variantId: "v1", quantity: 1 }],
    subtotal: 12999,
    shippingTotal: 0,
    appliedShippingOptionId: "nationwide",
    currencyCode: "PHP",
    shippingAddress: {
      address: "1 Main Street",
      fullName: "Jane Doe",
      phoneNumber: "09171234567",
      province: "Metro Manila",
      district: "Manila",
      commune: "Ermita",
      postCode: "1000",
      countryCode: "PH",
    },
  });
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: {
        "Idempotency-Key": "attempt-1",
        "X-Internal-API-Key": "internal-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        lines: [{ variantId: "v1", quantity: 1 }],
        fullName: "Jane Doe",
        phone: "09171234567",
        email: "jane@example.com",
        quoteFingerprint,
        shippingAddress: {
          address: "1 Main Street",
          fullName: "Jane Doe",
          phoneNumber: "09171234567",
          province: "Metro Manila",
          district: "Manila",
          commune: "Ermita",
          postCode: "1000",
          countryCode: "PH",
        },
      }),
    }),
    database,
    {
      APP_ENV: "production",
      DEFAULT_ORGANIZATION_ID: "uvs-production",
      INTERNAL_API_KEY: "internal-secret",
      PANCAKE_POS_API_KEY: "secret",
      PANCAKE_SHOP_ID: "430189493",
      PANCAKE_ORDER_CREATION_ENABLED: "true",
      PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
      PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Metro Manila",
      STOREFRONT_PUBLIC_URL: "https://store.example",
      fetch: async (input, init) => {
        upstreamBody = JSON.parse(String(init?.body));
        return new Response(
          JSON.stringify({
            id: "webcake-order-1",
            status: 0,
            status_name: "new",
          }),
          { status: 200 },
        );
      },
    },
  );
  assert.equal(response.status, 201);
  assert.equal((await response.json()).orderId, "webcake-order-1");
  assert.equal(upstreamBody?.items[0].product_id, "p1");
  assert.equal(upstreamBody?.items[0].variation_id, "v1");
  assert.equal(upstreamBody?.shipping_address.province, "Metro Manila");
  assert.ok(queries.some((sql) => sql.includes("worker_idempotency_records")));
});

test("POS timeout records a failed saga instead of leaving an accepted order invisible", async () => {
  const queries: string[] = [];
  let sagaCreated = false;
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      queries.push(sql);
      if (sql.includes("INSERT INTO public.worker_idempotency_records")) return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("UPDATE public.worker_idempotency_records")) return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("pancake_catalog_variation_projection")) return { rows: [{ shop_id: "430189493", pancake_product_id: "p1", pancake_variation_id: "v1", price_major: "100", remain_quantity: 4, availability: "available" }] as unknown as T[], rowCount: 1 };
      if (sql.includes("delivery_logistics_shipments")) return { rows: [{ failed_delivery_count: 0 }] as unknown as T[], rowCount: 1 };
      if (sql.includes("FROM public.pancake_order_sagas")) return { rows: sagaCreated ? [{ id: "00000000-0000-4000-8000-000000000001", state: "accepted", external_order_id: null, external_status: null, external_status_name: null, request_hash: String(values[1] ?? "") }] as unknown as T[] : [], rowCount: sagaCreated ? 1 : 0 };
      if (sql.includes("INSERT INTO public.pancake_order_sagas")) sagaCreated = true;
      return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  const quoteFingerprint = await createCheckoutQuoteFingerprint({
    validLines: [{ variantId: "v1", quantity: 1 }],
    subtotal: 100,
    shippingTotal: 0,
    appliedShippingOptionId: "nationwide",
    currencyCode: "PHP",
    shippingAddress: { address: "1 Main Street", fullName: "Jane Doe", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" },
  });
  await assert.rejects(
    () => handlePancakeOrderCreateRequest(
      new Request("https://worker.test/store/pancake/orders", {
        method: "POST",
        headers: { "Idempotency-Key": "provider-timeout", "X-Internal-API-Key": "internal-secret", "Content-Type": "application/json" },
        body: JSON.stringify({ lines: [{ variantId: "v1", quantity: 1 }], fullName: "Jane Doe", phone: "09171234567", email: "jane@example.com", quoteFingerprint, shippingAddress: { address: "1 Main Street", fullName: "Jane Doe", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" } }),
      }),
      database,
      { APP_ENV: "production", DEFAULT_ORGANIZATION_ID: "uvs-production", INTERNAL_API_KEY: "internal-secret", PANCAKE_POS_API_KEY: "secret", PANCAKE_POS_API_URL: "https://pos.pages.fm/api/v1", PANCAKE_SHOP_ID: "430189493", PANCAKE_ORDER_CREATION_ENABLED: "true", PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true", PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Metro Manila", fetch: async () => { throw new Error("provider_timeout"); } },
    ),
    /pancake_order_unavailable/,
  );
  assert.ok(queries.some((sql) => sql.includes("SET state='failed'")));
  assert.ok(queries.some((sql) => sql.includes("release_checkout_inventory_holds")));
  const catalogValidation = queries.find((sql) => sql.includes("pancake_catalog_variation_projection"));
  assert.ok(catalogValidation?.includes("GROUP BY h.organization_id,h.variant_id"));
  assert.ok(!catalogValidation?.includes("LEFT JOIN LATERAL"));
});

test("production checkout rejects a stale server-side shipping quote", async () => {
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("INSERT INTO public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("UPDATE public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("pancake_catalog_variation_projection"))
        return { rows: [{ shop_id: "shop-1", pancake_product_id: "p1", pancake_variation_id: "v1", price_major: "12999", remain_quantity: 4, availability: "available" }] as unknown as T[], rowCount: 1 };
      return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: { "Idempotency-Key": "stale-quote", "X-Internal-API-Key": "internal-secret" },
      body: JSON.stringify({
        lines: [{ variantId: "v1", quantity: 1 }],
        fullName: "Jane Doe",
        phone: "09171234567",
        email: "jane@example.com",
        quoteFingerprint: "stale",
        shippingAddress: { address: "1 Main Street", fullName: "Jane Doe", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" },
      }),
    }),
    database,
    { DEFAULT_ORGANIZATION_ID: "org-a", INTERNAL_API_KEY: "internal-secret", PANCAKE_ORDER_CREATION_ENABLED: "true", PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true", PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Metro Manila" },
  );
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "checkout_quote_changed" });
});

test("production checkout rejects incomplete or unsafe delivery addresses", async () => {
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("INSERT INTO public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("UPDATE public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("pancake_catalog_variation_projection"))
        return { rows: [{ shop_id: "shop-1", pancake_product_id: "p1", pancake_variation_id: "v1", price_major: "12999", remain_quantity: 4, availability: "available" }] as unknown as T[], rowCount: 1 };
      return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  const quoteFingerprint = await createCheckoutQuoteFingerprint({ validLines: [{ variantId: "v1", quantity: 1 }], subtotal: 12999, shippingTotal: 0, appliedShippingOptionId: "nationwide", currencyCode: "PHP" });
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: { "Idempotency-Key": "bad-address", "X-Internal-API-Key": "internal-secret" },
      body: JSON.stringify({ lines: [{ variantId: "v1", quantity: 1 }], fullName: "Jane Doe", phone: "0912345678", email: "jane@example.com", quoteFingerprint, shippingAddress: { address: "<script>alert(1)</script>", fullName: "Jane Doe", phoneNumber: "0912345678", province: "Metro Manila", district: "Manila", commune: "", postCode: "41AB", countryCode: "PH" } }),
    }),
    database,
    { DEFAULT_ORGANIZATION_ID: "org-a", INTERNAL_API_KEY: "internal-secret", PANCAKE_ORDER_CREATION_ENABLED: "true" },
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_shipping_address" });
});

test("checkout validates gateway orders before attempting payment", async () => {
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("INSERT INTO public.worker_idempotency_records")) {
        return {
          rows: [{ state: "pending", request_hash: "ignored" }],
          rowCount: 1,
        } as unknown as { rows: T[]; rowCount: number };
      }
      if (sql.includes("UPDATE public.worker_idempotency_records")) {
        return { rows: [], rowCount: 1 } as unknown as {
          rows: T[];
          rowCount: number;
        };
      }
      return { rows: [], rowCount: 0 } as unknown as {
        rows: T[];
        rowCount: number;
      };
    },
  };
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: {
        "Idempotency-Key": "attempt-gateway",
        "X-Internal-API-Key": "internal-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paymentMethod: "gateway" }),
    }),
    database,
    {
      DEFAULT_ORGANIZATION_ID: "org-a",
      INTERNAL_API_KEY: "internal-secret",
      PANCAKE_ORDER_CREATION_ENABLED: "true",
    },
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "required_order_fields_missing",
  });
});

test("checkout blocks order creation when the worker is not explicitly enabled", async () => {
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: {
        "Idempotency-Key": "attempt-disabled",
        "X-Internal-API-Key": "internal-secret",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paymentMethod: "cod" }),
    }),
    {
      async query<T extends Record<string, unknown>>() {
        return { rows: [], rowCount: 0 } as unknown as {
          rows: T[];
          rowCount: number;
        };
      },
    },
    {
      DEFAULT_ORGANIZATION_ID: "org-a",
      INTERNAL_API_KEY: "internal-secret",
      PANCAKE_POS_API_KEY: "secret",
      PANCAKE_ORDER_CREATION_ENABLED: "false",
    },
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: "pancake_order_creation_disabled",
  });
});

test("production order creation rejects requests without the internal proxy key before database access", async () => {
  let queried = false;
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: { "Idempotency-Key": "unauthorized-order" },
      body: JSON.stringify({}),
    }),
    {
      async query<T extends Record<string, unknown>>() {
        queried = true;
        return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
      },
    },
    {
      DEFAULT_ORGANIZATION_ID: "org-a",
      INTERNAL_API_KEY: "internal-secret",
      PANCAKE_ORDER_CREATION_ENABLED: "true",
    },
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "unauthorized" });
  assert.equal(queried, false);
});

test("invalid checkout payloads fail before the idempotency database claim", async () => {
  let queried = false;
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: {
        "Idempotency-Key": "invalid-before-database",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        paymentMethod: "cod",
        fullName: "Jane Doe",
        phone: "09171234567",
        email: "jane@example.com",
        shippingAddress: { address: "1 Main Street" },
        lines: [],
      }),
    }),
    {
      async query<T extends Record<string, unknown>>() {
        queried = true;
        return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
      },
    },
    { DEFAULT_ORGANIZATION_ID: "org-a", UVS_E2E_LOCAL: "1", UVS_STRESS_PROFILE: "local-simulated" },
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "required_order_fields_missing" });
  assert.equal(queried, false);
});

test("checkout preview rejects an oversized body before parsing or catalog work", async () => {
  let queried = false;
  const response = await handlePancakeCheckoutPreviewRequest(
    new Request("https://worker.test/store/pancake/checkout/preview", {
      method: "POST",
      headers: { "Content-Length": String(64 * 1024 + 1) },
      body: "{}",
    }),
    {
      async query<T extends Record<string, unknown>>() {
        queried = true;
        return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
      },
    },
    { DEFAULT_ORGANIZATION_ID: "org-a" },
  );
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { error: "payload_too_large" });
  assert.equal(queried, true);
});

test("checkout order rejects an oversized body before catalog validation or mutation claims", async () => {
  let queried = false;
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: {
        "Content-Length": String(64 * 1024 + 1),
        "Idempotency-Key": "oversized-before-claim",
        "X-Internal-API-Key": "internal-secret",
      },
      body: "{}",
    }),
    {
      async query<T extends Record<string, unknown>>() {
        queried = true;
        return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
      },
    },
    {
      DEFAULT_ORGANIZATION_ID: "org-a",
      INTERNAL_API_KEY: "internal-secret",
      PANCAKE_ORDER_CREATION_ENABLED: "true",
    },
  );
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { error: "payload_too_large" });
  assert.equal(queried, false);
});

test("local simulated checkout never calls Pancake", async () => {
  const reservations: Array<readonly unknown[]> = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string, values: readonly unknown[] = []) {
      if (sql.includes("INSERT INTO public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as {
          rows: T[];
          rowCount: number;
        };
      if (sql.includes("UPDATE public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as {
          rows: T[];
          rowCount: number;
        };
      if (sql.includes("pancake_catalog_variation_projection"))
        return {
          rows: [
            {
              shop_id: "shop-1",
              pancake_product_id: "p1",
              pancake_variation_id: "v1",
              price_major: "12999",
              // PostgreSQL numeric columns can arrive through the driver as strings.
              remain_quantity: "4",
              availability: "available",
            },
          ] as unknown as T[],
          rowCount: 1,
        };
      if (sql.includes("reserve_checkout_inventory_hold")) reservations.push(values);
      return { rows: [], rowCount: 0 } as unknown as {
        rows: T[];
        rowCount: number;
      };
    },
  };
  let providerCalled = false;
  const response = await handlePancakeOrderCreateRequest(
    new Request("http://127.0.0.1:8787/store/pancake/orders", {
      method: "POST",
      headers: {
        "Idempotency-Key": "local-simulated-1",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        lines: [{ variantId: "v1", quantity: 1 }],
        fullName: "Jane Doe",
        phone: "09171234567",
        email: "jane@example.com",
        shippingAddress: {
          address: "1 Main Street",
          fullName: "Jane Doe",
          phoneNumber: "09171234567",
          province: "Metro Manila",
          district: "Manila",
          commune: "Ermita",
          postCode: "1000",
          countryCode: "PH",
        },
      }),
    }),
    database,
    {
      DEFAULT_ORGANIZATION_ID: "org-a",
      PANCAKE_ORDER_CREATION_ENABLED: "false",
      UVS_E2E_LOCAL: "1",
      UVS_STRESS_PROFILE: "local-simulated",
      STOREFRONT_PUBLIC_URL: "http://127.0.0.1:3000",
      fetch: async () => {
        providerCalled = true;
        throw new Error("provider_must_not_be_called");
      },
    },
  );
  const payload = (await response.json()) as { orderId?: string };
  assert.equal(response.status, 201);
  assert.match(payload.orderId ?? "", /^stress_/);
  assert.equal(providerCalled, false);
  assert.equal(reservations.length, 1);
  assert.equal(reservations[0]?.[4], 4);
});

test("local simulated gateway checkout never calls HitPay", async () => {
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      if (sql.includes("INSERT INTO public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("UPDATE public.worker_idempotency_records"))
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      if (sql.includes("pancake_catalog_variation_projection"))
        return { rows: [{ shop_id: "shop-1", pancake_product_id: "p1", pancake_variation_id: "v1", price_major: "12999", remain_quantity: 4, availability: "available" }] as unknown as T[], rowCount: 1 };
      return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  let providerCalled = false;
  const response = await handlePancakeOrderCreateRequest(
    new Request("http://127.0.0.1:8787/store/pancake/orders", {
      method: "POST",
      headers: { "Idempotency-Key": "local-simulated-gateway-1", "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentMethod: "gateway",
        gatewayMethod: "card",
        lines: [{ variantId: "v1", quantity: 1 }],
        fullName: "Jane Doe",
        phone: "09171234567",
        email: "jane@example.com",
        shippingAddress: { address: "1 Main Street", fullName: "Jane Doe", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" },
      }),
    }),
    database,
    {
      DEFAULT_ORGANIZATION_ID: "org-a",
      UVS_E2E_LOCAL: "1",
      UVS_STRESS_PROFILE: "local-simulated",
      STOREFRONT_PUBLIC_URL: "http://127.0.0.1:3000",
      fetch: async () => { providerCalled = true; throw new Error("provider_must_not_be_called"); },
    },
  );
  const payload = (await response.json()) as { orderId?: string; checkoutUrl?: string | null };
  assert.equal(response.status, 201);
  assert.match(payload.orderId ?? "", /^stress_/);
  assert.match(payload.checkoutUrl ?? "", /localPayment=1/u);
  assert.equal(providerCalled, false);
});

test("sandbox order-slot exhaustion rejects before saga or inventory side effects", async () => {
  const queries: string[] = [];
  const database = {
    async query<T extends Record<string, unknown>>(sql: string) {
      queries.push(sql);
      if (sql.includes("INSERT INTO public.worker_idempotency_records") && !sql.includes("sandbox_order_slot_reserved")) {
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      }
      if (sql.includes("UPDATE public.worker_idempotency_records")) {
        return { rows: [], rowCount: 1 } as unknown as { rows: T[]; rowCount: number };
      }
      if (sql.includes("pancake_catalog_variation_projection")) {
        return { rows: [{ shop_id: "sandbox-shop", pancake_product_id: "p1", pancake_variation_id: "v1", price_major: "100", remain_quantity: 4, availability: "available" }] as unknown as T[], rowCount: 1 };
      }
      if (sql.includes("delivery_logistics_shipments")) {
        return { rows: [{ failed_delivery_count: 0 }] as unknown as T[], rowCount: 1 };
      }
      if (sql.includes("sandbox_order_slot_reserved")) {
        return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
      }
      return { rows: [], rowCount: 0 } as unknown as { rows: T[]; rowCount: number };
    },
  };
  const quoteFingerprint = await createCheckoutQuoteFingerprint({
    validLines: [{ variantId: "v1", quantity: 1 }],
    subtotal: 100,
    shippingTotal: 0,
    appliedShippingOptionId: "nationwide",
    currencyCode: "PHP",
    shippingAddress: { address: "1 Main Street", fullName: "Jane Doe", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" },
  });
  const response = await handlePancakeOrderCreateRequest(
    new Request("https://worker.test/store/pancake/orders", {
      method: "POST",
      headers: { "Idempotency-Key": "sandbox-slot-exhausted", "X-Internal-API-Key": "internal-secret", "Content-Type": "application/json" },
      body: JSON.stringify({ lines: [{ variantId: "v1", quantity: 1 }], fullName: "Jane Doe", phone: "09171234567", email: "jane@example.com", quoteFingerprint, shippingAddress: { address: "1 Main Street", fullName: "Jane Doe", phoneNumber: "09171234567", province: "Metro Manila", district: "Manila", commune: "Ermita", postCode: "1000", countryCode: "PH" } }),
    }),
    database,
    {
      APP_ENV: "dev",
      DEFAULT_ORGANIZATION_ID: "sandbox-org",
      INTERNAL_API_KEY: "internal-secret",
      PANCAKE_POS_API_KEY: "sandbox-key",
      PANCAKE_SHOP_ID: "sandbox-shop",
      PANCAKE_ORDER_CREATION_ENABLED: "true",
      PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED: "true",
      PANCAKE_SHIPPING_ALLOWED_PROVINCES: "Metro Manila",
      UVS_STRESS_PROFILE: "sandbox-mutation",
      UVS_STRESS_ALLOW_EXTERNAL_MUTATION: "1",
      UVS_STRESS_SANDBOX_ORGANIZATION_ID: "sandbox-org",
      UVS_STRESS_SANDBOX_SHOP_ID: "sandbox-shop",
      UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED: "1",
      UVS_STRESS_SANDBOX_PERMIT: JSON.stringify({ version: 1, organizationId: "sandbox-org", shopId: "sandbox-shop", paymentMode: "sandbox", logisticsMode: "held", fulfillmentEnabled: false, orderPrefix: "UVS-TEST-", maxOrders: 1, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() }),
    },
  );
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "sandbox_order_limit_reached" });
  assert.equal(queries.some((sql) => sql.includes("reserve_checkout_inventory_hold")), false);
  assert.equal(queries.some((sql) => sql.includes("INSERT INTO public.pancake_order_sagas")), false);
});
