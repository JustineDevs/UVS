import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "universal-music-store-cookie-consent-v1",
      "essential-only",
    );
  });
});

// These fixtures all exercise the same localStorage-backed cart surface. Keep
// them serial so parallel browser workers cannot interleave hydration and
// development-server compilation while asserting the same contract.
test.describe.configure({ mode: "serial" });

test.describe("cart loading state", () => {
  test.use({ javaScriptEnabled: false });

  test("cart exposes an accessible loading boundary while server hydration is pending", async ({
    page,
  }) => {
    await page.goto("/cart");
    const loadingBoundary = page
      .locator('[data-testid="cart-loading-skeleton"], main[aria-busy="true"]')
      .first();
    await expect(loadingBoundary).toBeAttached();
    await expect(loadingBoundary).toHaveAttribute("aria-busy", "true");
  });
});

test("cart ignores legacy max-stock state and rejects over-limit inline quantity edits", async ({
  page,
}) => {
  await page.route("**/api/cart/reconcile", async (route) => {
    const body = (await route.request().postDataJSON()) as {
      lines?: Array<{ variantId: string; quantity: number }>;
    };
    const lines = body.lines ?? [];
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: lines.reduce(
          (total, line) => total + line.quantity * 100,
          0,
        ),
        lines: lines.map((line) => ({
          ...line,
          slug: "canary",
          name: "Canary",
          sku: "CANARY",
          type: "Default",
          finish: "",
          price: 100,
          currencyCode: "PHP",
          availableQuantity: 5,
          status: line.quantity > 5 ? "over_limit" : "current",
        })),
      }),
    });
  });

  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v3",
      JSON.stringify([
        {
          variantId: "legacy",
          quantity: 866,
          name: "Legacy",
          slug: "legacy",
          sku: "legacy",
          type: "",
          finish: "",
          price: 1,
        },
      ]),
    );
    if (!localStorage.getItem("ums-commerce-cart-v5")) {
      localStorage.setItem(
        "ums-commerce-cart-v5",
        JSON.stringify([
          {
            variantId: "v1",
            quantity: 1,
            name: "Canary",
            slug: "canary",
            sku: "CANARY",
            type: "Default",
            finish: "",
            price: 100,
            availableQuantity: 900,
          },
        ]),
      );
    }
  });

  await page.goto("/cart");
  const quantity = page.getByRole("spinbutton", {
    name: /quantity for canary/i,
  });
  await expect(quantity).toHaveValue("1", { timeout: 15000 });
  await expect(page.getByText("Legacy")).toHaveCount(0);

  await quantity.fill("12");
  await quantity.press("Enter");
  await expect(quantity).toHaveValue("1");
  await expect(
    page.getByText("Only 5 available. Reduce the quantity before checkout."),
  ).toBeVisible();
  // The invalid edit is rejected and the draft returns to the valid quantity;
  // checkout becomes available again once reconciliation settles.
  await expect(page.getByRole("link", { name: "Proceed to checkout" })).toBeVisible({
    timeout: 15000,
  });

  await page.reload();
  await expect(
    page.getByRole("spinbutton", { name: /quantity for canary/i }),
  ).toHaveValue("1");

  const reloadedQuantity = page.getByRole("spinbutton", {
    name: /quantity for canary/i,
  });
  await reloadedQuantity.fill("0");
  await reloadedQuantity.press("Enter");
  await expect(page.getByText("Your bag is empty.")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Item removed from your bag.");
});

test("bound cart quantity edits synchronize the server line without stock clamping", async ({
  page,
}) => {
  let updateRequest: { variantId?: string; quantity?: number } | null = null;
  await page.route("**/api/cart/resume", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        cartId: "cart_bound_fixture",
        lines: [],
        available: true,
      }),
    }),
  );
  await page.route("**/api/cart/reconcile", async (route) => {
    const body = (await route.request().postDataJSON()) as {
      lines?: Array<{ variantId: string; quantity: number }>;
    };
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: (body.lines ?? []).reduce(
          (total, line) => total + line.quantity * 100,
          0,
        ),
        lines: (body.lines ?? []).map((line) => ({
          ...line,
          slug: "bound-fixture",
          name: "Bound fixture",
          sku: "BOUND",
          type: "Default",
          finish: "",
          price: 100,
          currencyCode: "PHP",
          availableQuantity: 5,
          status: "current",
        })),
      }),
    });
  });
  await page.route("**/api/cart/line", async (route) => {
    if (route.request().method() === "PUT") {
      updateRequest = (await route
        .request()
        .postDataJSON()) as typeof updateRequest;
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ ok: true, updated: 1 }),
      });
      return;
    }
    await route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "bound-v1",
          quantity: 1,
          name: "Bound fixture",
          slug: "bound-fixture",
          sku: "BOUND",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart");
  await expect(page.locator("[data-cart-source]")).toHaveAttribute(
    "data-cart-source",
    "local-draft",
  );
  const quantity = page.getByRole("spinbutton", {
    name: /quantity for bound fixture/i,
  });
  await expect(quantity).toHaveValue("1", { timeout: 15000 });
  await quantity.fill("3");
  await quantity.press("Enter");
  await expect(quantity).toHaveValue("3");
  expect(updateRequest).toEqual({ variantId: "bound-v1", quantity: 3 });
});

test("serializes rapid quantity edits and commits the latest value", async ({
  page,
}) => {
  const requests: Array<{ variantId?: string; quantity?: number }> = [];
  let reconcileRequests = 0;
  let releaseFirst: (() => void) | undefined;
  const firstRequestFinished = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  await page.route("**/api/cart/resume", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        cartId: "cart_race_fixture",
        lines: [],
        available: true,
      }),
    }),
  );
  await page.route("**/api/cart/reconcile", async (route) => {
    reconcileRequests += 1;
    const body = (await route.request().postDataJSON()) as {
      lines?: Array<{ variantId: string; quantity: number }>;
    };
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: (body.lines ?? []).reduce(
          (total, line) => total + line.quantity * 100,
          0,
        ),
        lines: (body.lines ?? []).map((line) => ({
          ...line,
          slug: "race-fixture",
          name: "Race fixture",
          sku: "RACE",
          type: "Default",
          finish: "",
          price: 100,
          currencyCode: "PHP",
          availableQuantity: 10,
          status: "current",
        })),
      }),
    });
  });
  await page.route("**/api/cart/line", async (route) => {
    const body = (await route.request().postDataJSON()) as {
      variantId?: string;
      quantity?: number;
    };
    requests.push(body);
    if (requests.length === 1) {
      await firstRequestFinished;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true, updated: 1 }),
    });
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "race-v1",
          quantity: 1,
          name: "Race fixture",
          slug: "race-fixture",
          sku: "RACE",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart");
  const quantity = page.getByRole("spinbutton", {
    name: /quantity for race fixture/i,
  });
  await expect(quantity).toHaveValue("1", { timeout: 15000 });
  await quantity.fill("3");
  await quantity.press("Enter");
  await expect.poll(() => requests.length).toBe(1);
  await quantity.fill("5");
  await quantity.press("Enter");
  await expect.poll(() => requests.length).toBe(1);
  releaseFirst?.();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests).toEqual([
    { variantId: "race-v1", quantity: 3 },
    { variantId: "race-v1", quantity: 5 },
  ]);
  // The page performs an initial authoritative refresh in addition to the
  // two quantity-driven refreshes; assert the serialized updates without
  // coupling the regression to incidental startup timing.
  await expect.poll(() => reconcileRequests).toBeGreaterThanOrEqual(2);
  expect(reconcileRequests).toBeLessThan(10);
});

test("cart commits a typed quantity when the field loses focus", async ({
  page,
}) => {
  await page.route("**/api/cart/reconcile", async (route) => {
    const body = (await route.request().postDataJSON()) as {
      lines?: Array<{ variantId: string; quantity: number }>;
    };
    const quantity = body.lines?.[0]?.quantity ?? 1;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: quantity * 100,
        lines: [
          {
            variantId: "blur-v1",
            quantity,
            slug: "blur-item",
            name: "Blur item",
            sku: "BLUR",
            type: "Default",
            finish: "",
            price: 100,
            currencyCode: "PHP",
            availableQuantity: 5,
            status: "current",
          },
        ],
      }),
    });
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "blur-v1",
          quantity: 1,
          name: "Blur item",
          slug: "blur-item",
          sku: "BLUR",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart", { waitUntil: "domcontentloaded" });
  const quantity = page.getByRole("spinbutton", {
    name: /quantity for blur item/i,
  });
  await expect(quantity).toHaveValue("1", { timeout: 15000 });
  await quantity.fill("2");
  await quantity.blur();
  await expect(quantity).toHaveValue("2");
  await expect(page.getByTestId("authoritative-cart-total")).toContainText(
    "200",
  );
});

test("cart keeps the bag visible and blocks checkout when reconciliation is unavailable", async ({
  page,
}) => {
  await page.route("**/api/cart/reconcile", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "temporarily unavailable" }),
    }),
  );
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "outage-v1",
          quantity: 1,
          name: "Outage fixture",
          slug: "outage-fixture",
          sku: "OUTAGE",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart");
  await expect(page.getByText("Outage fixture")).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId("cart-total-source")).toHaveText(
    /Estimate from your saved bag/,
  );
  await expect(
    page.getByText(
      "Prices and availability could not be refreshed. Refresh before checkout.",
    ),
  ).toBeVisible();
  const checkout = page.getByRole("button", {
    name: "Refresh before checkout",
  });
  await expect(checkout).toBeDisabled();
  await expect(checkout).toHaveAttribute(
    "aria-describedby",
    "cart-checkout-blocked",
  );
});

test("cart recovers from reconciliation outage before enabling checkout", async ({
  page,
}) => {
  let attempts = 0;
  await page.route("**/api/cart/reconcile**", async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "temporarily unavailable" }),
      });
      return;
    }
    const body = (await route.request().postDataJSON()) as {
      lines?: Array<{ variantId: string; quantity: number }>;
    };
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: (body.lines ?? []).reduce(
          (total, line) => total + line.quantity * 100,
          0,
        ),
        lines: (body.lines ?? []).map((line) => ({
          ...line,
          slug: "recovery-fixture",
          name: "Recovery fixture",
          sku: "RECOVERY",
          type: "Default",
          finish: "",
          price: 100,
          currencyCode: "PHP",
          availableQuantity: 5,
          status: "current",
        })),
      }),
    });
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "recovery-v1",
          quantity: 1,
          name: "Recovery fixture",
          slug: "recovery-fixture",
          sku: "RECOVERY",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart");
  await expect(
    page.getByRole("button", { name: "Refresh before checkout" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Refresh bag" }).click();
  await expect(
    page.getByRole("link", { name: "Proceed to checkout" }),
  ).toBeVisible();
  expect(attempts).toBe(2);
});

test("cart mobile actions and trust links keep thumb-sized targets", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/cart/reconcile", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: 100,
        lines: [
          {
            variantId: "mobile-v1",
            quantity: 1,
            slug: "mobile-item",
            name: "Mobile item",
            sku: "MOBILE",
            type: "Default",
            finish: "",
            price: 100,
            currencyCode: "PHP",
            availableQuantity: 5,
            status: "current",
          },
        ],
      }),
    }),
  );
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "mobile-v1",
          quantity: 1,
          name: "Mobile item",
          slug: "mobile-item",
          sku: "MOBILE",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("spinbutton", { name: /quantity for mobile item/i }),
  ).toBeVisible();
  for (const locator of [
    page.getByRole("button", { name: "Decrease quantity" }),
    page.getByRole("spinbutton", { name: /quantity for mobile item/i }),
    page.getByRole("button", { name: "Increase quantity" }),
    page.getByRole("button", { name: /Remove mobile item/i }),
    page.getByRole("link", { name: "Proceed to checkout" }),
    page.getByRole("link", { name: "Review our return policy" }),
    page.getByRole("link", { name: "Contact customer support" }),
  ]) {
    await expect(locator).toBeVisible();
    expect(
      await locator.evaluate((node) =>
        Math.round(node.getBoundingClientRect().height),
      ),
    ).toBeGreaterThanOrEqual(44);
  }
});

test("cart identifies unavailable variants instead of presenting a stock count", async ({
  page,
}) => {
  await page.route("**/api/cart/reconcile", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: 0,
        lines: [
          {
            variantId: "gone-v1",
            quantity: 1,
            slug: "gone-item",
            name: "Discontinued item",
            price: 100,
            currencyCode: "PHP",
            availableQuantity: 0,
            status: "unavailable",
          },
        ],
      }),
    }),
  );
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "gone-v1",
          quantity: 1,
          name: "Discontinued item",
          slug: "gone-item",
          sku: "GONE",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart");
  await expect(
    page.getByText(
      "This item is no longer available. Remove it before checkout.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Resolve unavailable items" }),
  ).toBeDisabled();
});

test("cart replaces stale display pricing with the authoritative reconciliation", async ({
  page,
}) => {
  await page.route("**/api/cart/reconcile", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: 250,
        reconciledAt: "2026-08-23T12:00:00.000Z",
        lines: [
          {
            variantId: "stale-price",
            quantity: 1,
            slug: "stale-price",
            name: "Freshly priced item",
            sku: "FRESH-1",
            type: "Default",
            finish: "",
            price: 250,
            currencyCode: "PHP",
            availableQuantity: 10,
            status: "current",
          },
        ],
      }),
    }),
  );
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "stale-price",
          quantity: 1,
          name: "Stale item",
          slug: "stale-price",
          sku: "STALE-1",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });
  await page.goto("/cart", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Freshly priced item")).toBeVisible();
  await expect(page.getByTestId("cart-total-source")).toHaveText(
    /Updated from the live catalog/,
  );
  await expect(page.getByTestId("cart-last-reconciled")).toHaveText(
    /Last checked/,
  );
  await expect(page.getByTestId("authoritative-cart-total")).toHaveAttribute(
    "data-total-source",
    "catalog-reconciled",
  );
  await expect(page.getByTestId("authoritative-cart-total")).toContainText(
    "250",
  );
});

test("cart exposes safe per-line reconciliation errors", async ({ page }) => {
  await page.route("**/api/cart/reconcile", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Catalog reconciliation is temporarily unavailable",
        lines: [{ variantId: "fixture-error", status: "error" }],
      }),
    }),
  );
  await page.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "fixture-error",
          quantity: 1,
          name: "Error fixture",
          slug: "error-fixture",
          sku: "ERROR-1",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });
  await page.goto("/cart", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("This item could not be refreshed. Try again."),
  ).toBeVisible();
  await expect(page.getByTestId("authoritative-cart-total")).toHaveAttribute(
    "data-total-source",
    "local-cache",
  );
  await expect(page.getByTestId("authoritative-cart-total")).toHaveAttribute(
    "aria-label",
    "Estimated cart total; refresh before checkout",
  );
  await expect(
    page.locator("[data-price-source=local-cache]").first(),
  ).toHaveAttribute(
    "aria-label",
    "Estimated price for Error fixture; refresh before checkout",
  );
});

test("cart reconciles a quantity update received from another tab", async ({
  page,
  context,
}) => {
  await context.route("**/api/cart/resume", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ lines: [], cartId: null, available: false }),
    }),
  );
  await context.route("**/api/cart/reconcile", async (route) => {
    const body = (await route.request().postDataJSON()) as {
      lines?: Array<{ variantId: string; quantity: number }>;
    };
    const lines = body.lines ?? [];
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        currency: "PHP",
        cartTotal: lines.reduce(
          (total, line) => total + line.quantity * 100,
          0,
        ),
        lines: lines.map((line) => ({
          ...line,
          slug: "cross-tab",
          name: "Cross tab",
          sku: "CROSS-TAB",
          type: "Default",
          finish: "",
          price: 100,
          currencyCode: "PHP",
          availableQuantity: 10,
          status: "current",
        })),
      }),
    });
  });
  await context.addInitScript(() => {
    localStorage.setItem(
      "ums-commerce-cart-v5",
      JSON.stringify([
        {
          variantId: "cross-tab-v1",
          quantity: 1,
          name: "Cross tab",
          slug: "cross-tab",
          sku: "CROSS-TAB",
          type: "Default",
          finish: "",
          price: 100,
        },
      ]),
    );
  });

  await page.goto("/cart");
  await expect(
    page.getByRole("spinbutton", { name: /quantity for cross tab/i }),
  ).toHaveValue("1");
  const secondTab = await context.newPage();
  await secondTab.goto("/cart");
  const secondQuantity = secondTab.getByRole("spinbutton", {
    name: /quantity for cross tab/i,
  });
  await expect(secondQuantity).toHaveValue("1");

  const firstQuantity = page.getByRole("spinbutton", {
    name: /quantity for cross tab/i,
  });
  await firstQuantity.fill("3");
  await firstQuantity.press("Enter");
  await expect(secondQuantity).toHaveValue("3", { timeout: 15_000 });
  await secondTab.close();
});

test("cart reconciliation rejects an unknown canonical variant", async ({
  request,
}) => {
  const baseUrl =
    process.env.PLAYWRIGHT_BASE_URL ??
    `http://127.0.0.1:${process.env.PLAYWRIGHT_WEB_PORT ?? "3000"}`;
  const origin = new URL(baseUrl).origin;
  const response = await request.post(
    new URL("/api/cart/reconcile", baseUrl).toString(),
    {
      headers: { origin },
      data: {
        lines: [
          {
            variantId: "forged-variant-with-client-price",
            quantity: 1,
          },
        ],
      },
    },
  );
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({
    error: "Catalog reconciliation is temporarily unavailable",
    lines: [{ variantId: "forged-variant-with-client-price", status: "error" }],
  });
});
