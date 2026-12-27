import { expect, test } from "@playwright/test";

import { gotoFirstCatalogPdp } from "../helpers/storefront";
import { e2eAdminLogin } from "../helpers/admin-e2e-auth";
import { strictAdminE2e, strictCatalog } from "../fixtures/env";

test.describe("storefront and admin UI surface matrix", () => {
  test("catalog PDP buy box reaches ready state when Webcake has products", async ({ page }) => {
    const slug = await gotoFirstCatalogPdp(page);
    if (!slug) {
      if (strictCatalog()) {
        throw new Error("Catalog E2E prerequisite missing: no published storefront product is available.");
      }
      test.skip(true, "No Webcake catalog product is available.");
      return;
    }
    const add = page.locator('[data-testid="pdp-add-to-bag"]:visible').first();
    await expect(add).toBeVisible({ timeout: 30_000 });
    await expect(add).toBeEnabled({ timeout: 45_000 });
  });

  test("authenticated admin renders without a runtime error banner", async ({ page }) => {
    const login = await e2eAdminLogin(page);
    if (login !== "ok") {
      if (strictAdminE2e()) {
        throw new Error(`Admin E2E prerequisite missing: ${login}. Configure E2E_ADMIN_AUTH and staff fixtures.`);
      }
      test.skip(true, "Admin E2E auth is not configured.");
      return;
    }
    await expect(page.locator("body")).toBeVisible();
    expect(await page.locator("body").innerText()).not.toMatch(/Unhandled Runtime Error/i);
  });
});
