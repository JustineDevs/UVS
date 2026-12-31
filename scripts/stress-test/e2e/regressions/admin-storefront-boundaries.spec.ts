import { test, expect } from "@playwright/test";
import { gotoFirstCatalogPdp } from "../helpers/storefront";
import { strictCatalog } from "../fixtures/env";

const adminBase = process.env.PLAYWRIGHT_WEB_URL ?? "http://127.0.0.1:3000";

test.describe("admin and storefront boundary regressions", () => {
  test("admin auth keeps its callback on the admin origin", async ({ page }) => {
    await page.goto(`${adminBase}/admin`, { waitUntil: "domcontentloaded" });
    if (!/\/sign-in\?callbackUrl=/i.test(page.url())) {
      // Auth-disabled local runs intentionally expose the admin shell directly;
      // the boundary invariant still holds when the shell stays same-origin.
      const configuredOrigin =
        process.env.NEXT_PUBLIC_SITE_URL ??
        process.env.PUBLIC_STOREFRONT_URL ??
        adminBase;
      expect(new URL(page.url()).origin).toBe(new URL(configuredOrigin).origin);
      return;
    }

    const callback = new URL(page.url()).searchParams.get("callbackUrl");
    expect(callback).toBe("/admin");
    // The unified app may canonicalize 127.0.0.1 to the configured public
    // origin (localhost locally, the deployed host in production). The
    // security invariant is that auth stays on that configured origin.
    const configuredOrigin =
      process.env.NEXT_PUBLIC_SITE_URL ??
      process.env.PUBLIC_STOREFRONT_URL ??
      adminBase;
    const expectedOrigin = new URL(configuredOrigin).origin;
    expect(new URL(page.url()).origin).toBe(expectedOrigin);
  });

  test("product specifications fill the service-information space", async ({ page }) => {
    if (!(await gotoFirstCatalogPdp(page))) {
      if (strictCatalog()) {
        throw new Error("Catalog E2E prerequisite missing: no product is available for PDP layout verification.");
      }
      test.skip(true, "No published catalog product is available for PDP layout verification.");
      return;
    }

    const serviceInfo = page.getByRole("region", { name: "Service information" });
    const specifications = page.locator('[data-pdp-section="specifications"]:visible').first();

    await expect(serviceInfo).toBeVisible({ timeout: 120_000 });
    await expect(specifications).toBeVisible({ timeout: 120_000 });

    const serviceBox = await serviceInfo.boundingBox();
    const specificationBox = await specifications.boundingBox();
    expect(serviceBox).not.toBeNull();
    expect(specificationBox).not.toBeNull();
    expect(specificationBox!.y).toBeGreaterThan(serviceBox!.y + serviceBox!.height);
  });

  test("product details keep the original stack with separated specifications", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    if (!(await gotoFirstCatalogPdp(page))) {
      if (strictCatalog()) {
        throw new Error("Catalog E2E prerequisite missing: no product is available for PDP layout verification.");
      }
      test.skip(true, "No published catalog product is available for PDP layout verification.");
      return;
    }

    const overview = page.locator('[data-pdp-section="overview"]:visible').first();
    const buildNotes = page.locator('[data-pdp-section="build"]:visible').first();
    const shipping = page.locator('[data-pdp-section="shipping"]:visible').first();
    const description = page.locator('[data-pdp-section="description"]:visible').first();
    const specifications = page.locator('[data-pdp-section="specifications"]:visible').first();

    await expect(overview).toBeVisible({ timeout: 120_000 });
    await expect(buildNotes).toBeVisible();
    await expect(shipping).toBeVisible();
    await expect(description).toBeVisible();
    await expect(specifications).toBeVisible();

    // Icon labels must never leak as visible text when the optional icon font
    // is unavailable; the PDP owns its controls with rendered SVG icons.
    await expect(page.getByText("expand_more", { exact: true })).toHaveCount(0);
    await expect(page.getByText("favorite", { exact: true })).toHaveCount(0);
    expect(await page.locator('[data-pdp-section] svg').count()).toBeGreaterThanOrEqual(5);

    const left = await overview.boundingBox();
    const right = await description.boundingBox();
    const build = await buildNotes.boundingBox();
    const shippingBox = await shipping.boundingBox();
    const rightSpecs = await specifications.boundingBox();
    expect(left).not.toBeNull();
    expect(right).not.toBeNull();
    expect(build).not.toBeNull();
    expect(shippingBox).not.toBeNull();
    expect(rightSpecs).not.toBeNull();
    expect(Math.abs(left!.x - right!.x)).toBeLessThan(2);
    expect(rightSpecs!.x).toBeGreaterThan(left!.x);
    expect(build!.y).toBeGreaterThan(left!.y);
    expect(shippingBox!.y).toBeGreaterThan(build!.y);

    const serviceInfo = page.getByRole("region", { name: "Service information" });
    const serviceBox = await serviceInfo.boundingBox();
    expect(serviceBox).not.toBeNull();
    expect(rightSpecs!.y).toBeGreaterThan(serviceBox!.y + serviceBox!.height);
  });
});
