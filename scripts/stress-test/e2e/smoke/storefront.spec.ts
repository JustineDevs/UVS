import { test, expect } from "@playwright/test";

import { expectCheckoutShellVisible, gotoFirstCatalogPdp } from "../helpers/storefront";
import { setViewport } from "../helpers/viewports";
import { strictCatalog } from "../fixtures/env";

test.describe("Webcake-backed storefront smoke", () => {
  test("home renders the primary storefront navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("nav-home")).toBeVisible();
    await expect(page.getByTestId("nav-shop")).toBeVisible();
    await expect(page.getByTestId("nav-checkout")).toBeVisible();
  });

  test("shop renders a catalog state", async ({ page }) => {
    await page.goto("/shop");
    await expect(page.getByRole("heading").first()).toBeVisible();
  });

  test("first Webcake catalog product can open its detail page", async ({ page }) => {
    const slug = await gotoFirstCatalogPdp(page);
    if (!slug) {
      if (strictCatalog()) {
        throw new Error("Catalog E2E prerequisite missing: no published storefront product is available.");
      }
      test.skip(true, "No published Webcake products are available for this environment.");
      return;
    }
    await expect(page.locator('[data-testid="pdp-add-to-bag"]:visible').first()).toBeEnabled();
  });

  test("guest checkout shell loads and fails closed without a catalog session", async ({ page }) => {
    await page.goto("/checkout?guest=1");
    await expectCheckoutShellVisible(page);
  });

  test("mobile checkout controls remain usable", async ({ page }) => {
    await setViewport(page, "mobile");
    await page.goto("/checkout?guest=1", { waitUntil: "domcontentloaded" });
    const action = page.getByTestId("checkout-submit-pay").or(page.getByTestId("checkout-unavailable-retry")).first();
    await expect(action).toBeVisible({ timeout: 30_000 });
    expect(await action.evaluate((node) => Math.round(node.getBoundingClientRect().height))).toBeGreaterThanOrEqual(44);
  });
});
