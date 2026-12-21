import { test, expect } from "@playwright/test";

import { gotoFirstCatalogPdp } from "../helpers/storefront";
import { strictCatalog } from "../fixtures/env";

test.describe("@workflow @local-simulated bounded commerce lifecycle", () => {
  test.skip(
    process.env.UVS_STRESS_PROFILE !== "local-simulated" ||
      process.env.UVS_E2E_LOCAL !== "1",
    "This flow is restricted to the explicit local-simulated stress profile.",
  );

  test("auth → profile → checkout → order → cancel", async ({
    page,
    request,
  }) => {
    const session = await request.get("/api/auth/session");
    expect(session.ok(), `/api/auth/session ${session.status()}`).toBeTruthy();
    expect((await session.json())?.user?.email).toBeTruthy();

    const profile = await request.get("/api/account/profile/status");
    expect(
      profile.ok(),
      `/api/account/profile/status ${profile.status()}`,
    ).toBeTruthy();
    expect((await profile.json()).complete).toBe(true);

    const slug = await gotoFirstCatalogPdp(page);
    if (!slug && strictCatalog()) {
      throw new Error(
        "Storefront↔POS proof requires a published preview catalog; the catalog was empty or unavailable.",
      );
    }
    test.skip(
      !slug,
      "No published catalog products are available for local simulation.",
    );
    await expect(page.getByTestId("pdp-add-to-bag").first()).toBeEnabled({
      timeout: 45_000,
    });
    await page.getByTestId("pdp-add-to-bag").first().click();
    await page.goto("/checkout", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("checkout-submit-pay")).toBeVisible({
      timeout: 45_000,
    });

    await page.getByTestId("checkout-terms-checkbox").check();
    await page.getByTestId("checkout-submit-pay").click();
    await expect(page).toHaveURL(/\/account\/orders\/stress_/);
    const orderId = decodeURIComponent(
      new URL(page.url()).pathname.split("/").pop() ?? "",
    );
    expect(orderId).toMatch(/^stress_/);
    const orderReference = `UMS-${orderId
      .replace(/^order_/, "")
      .slice(-8)
      .toUpperCase()}`;
    await expect(
      page.getByRole("heading", { name: `Order #${orderReference}` }),
    ).toBeVisible({ timeout: 45_000 });
    await expect(
      page.getByText("Payment pending", { exact: true }).first(),
    ).toBeVisible();

    const workerBaseUrl =
      process.env.PLAYWRIGHT_WORKER_URL ??
      `http://127.0.0.1:${process.env.CLOUDFLARE_DEV_PORT ?? "8787"}`;
    const cancel = await request.post(
      `${workerBaseUrl}/store/stress/orders/${encodeURIComponent(orderId)}/cancel`,
    );
    expect(
      cancel.ok(),
      `/api/stress/orders/:id/cancel ${cancel.status()}`,
    ).toBeTruthy();
    expect((await cancel.json()).status).toBe("cancelled");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Cancelled", { exact: true }).first(),
    ).toBeVisible({ timeout: 45_000 });
  });

  test("auth → checkout → simulated card payment → cancel", async ({
    page,
    request,
  }) => {
    const session = await request.get("/api/auth/session");
    expect(session.ok(), `/api/auth/session ${session.status()}`).toBeTruthy();
    expect((await session.json())?.user?.email).toBeTruthy();

    const profile = await request.get("/api/account/profile/status");
    expect(
      profile.ok(),
      `/api/account/profile/status ${profile.status()}`,
    ).toBeTruthy();
    expect((await profile.json()).complete).toBe(true);

    const slug = await gotoFirstCatalogPdp(page);
    if (!slug && strictCatalog()) {
      throw new Error(
        "Storefront↔POS proof requires a published preview catalog; the catalog was empty or unavailable.",
      );
    }
    test.skip(
      !slug,
      "No published catalog products are available for local simulation.",
    );
    await expect(page.getByTestId("pdp-add-to-bag").first()).toBeEnabled({
      timeout: 45_000,
    });
    await page.getByTestId("pdp-add-to-bag").first().click();
    await page.goto("/checkout", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("checkout-submit-pay")).toBeVisible({
      timeout: 45_000,
    });

    const essentialCookies = page.getByRole("button", { name: "Essential only" });
    if (await essentialCookies.isVisible().catch(() => false)) {
      await essentialCookies.click();
    }
    await page.locator('label[for="payment-method-card"]').click();
    await page.getByTestId("checkout-terms-checkbox").check();
    await expect(page.getByTestId("checkout-submit-pay")).toBeEnabled({
      timeout: 45_000,
    });
    await page.getByTestId("checkout-submit-pay").click();
    await expect(page).toHaveURL(/\/checkout\?localPayment=1&order=stress_/);
    const orderId = new URL(page.url()).searchParams.get("order") ?? "";
    expect(orderId).toMatch(/^stress_/);

    const workerBaseUrl =
      process.env.PLAYWRIGHT_WORKER_URL ??
      `http://127.0.0.1:${process.env.CLOUDFLARE_DEV_PORT ?? "8787"}`;
    const cancel = await request.post(
      `${workerBaseUrl}/store/stress/orders/${encodeURIComponent(orderId)}/cancel`,
    );
    expect(
      cancel.ok(),
      `/api/stress/orders/:id/cancel ${cancel.status()}`,
    ).toBeTruthy();
    expect((await cancel.json()).status).toBe("cancelled");
  });
});
