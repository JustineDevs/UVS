import "../runtime-logs-init";
import { test, expect } from "@playwright/test";

const base = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

test.describe("Storefront commerce API hardening", () => {
  test("cart replaces a stale local price with the reconciled catalog price", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "ums-commerce-cart-v5",
        JSON.stringify([
          {
            variantId: "variant-stale-price",
            quantity: 1,
            name: "Stale price fixture",
            slug: "stale-price-fixture",
            sku: "STALE-PRICE",
            type: "Default",
            finish: "",
            price: 100,
            currencyCode: "PHP",
          },
        ]),
      );
    });
    await page.route("**/api/cart/reconcile", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          lines: [
            {
              variantId: "variant-stale-price",
              quantity: 1,
              name: "Stale price fixture",
              slug: "stale-price-fixture",
              sku: "STALE-PRICE",
              type: "Default",
              finish: "",
              price: 250,
              availableQuantity: 4,
              currencyCode: "PHP",
              status: "current",
            },
          ],
          cartTotal: 250,
          currency: "PHP",
          reconciledAt: "2026-09-28T00:00:00.000Z",
        }),
      });
    });

    await page.goto(`${base}/cart`, { waitUntil: "domcontentloaded" });
    await expect(
      page.locator('[data-price-source="webcake-reconciled"]'),
    ).toHaveText(/250/);
    await expect(page.getByTestId("authoritative-cart-total")).toHaveText(
      /250/,
    );
    await expect(page.getByTestId("cart-total-source")).toContainText(
      "live catalog",
    );
    await expect(
      page.getByRole("link", { name: "Proceed to checkout" }),
    ).toBeVisible();
  });

  test("POST /api/cart/attach-customer returns 401 without session", async ({
    request,
  }) => {
    const res = await request.post(`${base}/api/cart/attach-customer`, {
      data: {},
      failOnStatusCode: false,
    });
    expect(res.status()).toBe(401);
  });

  test("POST /api/cart/merge returns 401 without session", async ({
    request,
  }) => {
    const res = await request.post(`${base}/api/cart/merge`, {
      data: {
        guestLines: [{ variantId: "variant_test", quantity: 1 }],
      },
      failOnStatusCode: false,
    });
    expect(res.status()).toBe(401);
  });

  test("cart bind and resume do not accept bearer-like identifiers without session ownership", async ({
    request,
  }) => {
    const bind = await request.post(`${base}/api/cart/bind`, {
      data: { cartId: "cart_01HZABC" },
      failOnStatusCode: false,
    });
    const resume = await request.get(
      `${base}/api/cart/resume?cartId=cart_01HZABC`,
      {
        failOnStatusCode: false,
      },
    );
    expect(bind.status()).toBe(403);
    expect(resume.status()).toBe(403);
  });

  test("checkout and recovery telemetry reject cross-site mutations", async ({
    request,
  }) => {
    const headers = {
      Origin: "https://evil.example",
      Referer: "https://evil.example/form",
    };
    for (const [path, data] of [
      [
        "/api/checkout/pancake-preview",
        { lines: [{ variantId: "variant_test", quantity: 1 }] },
      ],
      ["/api/cart/abandonment", { lines: [{ variantId: "variant_test" }] }],
      [
        "/api/cart/reconcile",
        { lines: [{ variantId: "variant_test", slug: "probe", quantity: 1 }] },
      ],
      [
        "/api/checkout/pancake-order",
        { lines: [{ variantId: "variant_test", quantity: 1 }] },
      ],
    ] as const) {
      const response = await request.post(`${base}${path}`, {
        headers,
        data,
        failOnStatusCode: false,
      });
      expect(response.status(), path).toBe(403);
    }
  });
});
