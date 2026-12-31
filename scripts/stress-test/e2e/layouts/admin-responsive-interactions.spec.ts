import { expect, test } from "@playwright/test";
import { signInAsAdmin } from "../fixtures/admin-auth";
import { strictAdminE2e } from "../fixtures/env";

function skipOrFailWithoutAdmin(auth: string): void {
  if (auth === "ok") return;
  if (strictAdminE2e()) {
    throw new Error(`Admin E2E prerequisite missing: ${auth}. Configure E2E_ADMIN_AUTH and staff fixtures.`);
  }
  test.skip(true, `Admin authentication unavailable: ${auth}`);
}

async function gotoWithRetry(page: Parameters<typeof signInAsAdmin>[0], route: string) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await page.goto(route, { waitUntil: "commit", timeout: 120_000 });
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await page.waitForTimeout(attempt * 1_000);
    }
  }
  throw lastError;
}

test.describe("admin responsive interactions", () => {
  test("mobile navigation opens, closes, and stays within the viewport", async ({ page }) => {
    const auth = await signInAsAdmin(page);
    skipOrFailWithoutAdmin(auth);

    await page.setViewportSize({ width: 390, height: 844 });
    await gotoWithRetry(page, "/admin");

    const menuButton = page.getByRole("button", { name: "Open navigation menu" });
    await expect(menuButton).toBeVisible({ timeout: 120_000 });
    await menuButton.click();

    const sidebar = page.locator("#admin-sidebar-nav");
    await expect(sidebar).toBeVisible();
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 390);

    await page.keyboard.press("Escape");
    await expect(sidebar).toHaveClass(/-translate-x-full/);
  });

  test("narrow laptop header uses visible icon controls", async ({ page }) => {
    const auth = await signInAsAdmin(page);
    skipOrFailWithoutAdmin(auth);

    await page.setViewportSize({ width: 980, height: 926 });
    await gotoWithRetry(page, "/admin");

    const menu = page.getByRole("button", { name: "Open navigation menu" });
    const search = page.getByRole("button", { name: "Open search" });
    await expect(menu).toBeVisible({ timeout: 120_000 });
    await expect(search).toBeVisible({ timeout: 120_000 });
    await expect(menu.locator("svg")).toBeVisible();
    await expect(search.locator("svg")).toBeVisible();
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 980);
  });

  test("product preview expands and closes without phone overflow", async ({ page }) => {
    const auth = await signInAsAdmin(page);
    skipOrFailWithoutAdmin(auth);

    await page.setViewportSize({ width: 390, height: 844 });
    await gotoWithRetry(page, "/admin/build");
    const [preview] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByRole("button", { name: "Preview" }).click(),
    ]);
    await preview.waitForLoadState("domcontentloaded");
    await expect(preview).toHaveURL(/adminPreview=1/);
    await preview.setViewportSize({ width: 390, height: 844 });
    await expect(preview.locator("html")).toHaveJSProperty("scrollWidth", 390);
    await preview.close();
  });

  test("commerce integration controls stay contained and readable on desktop", async ({ page }) => {
    const auth = await signInAsAdmin(page);
    skipOrFailWithoutAdmin(auth);

    await page.setViewportSize({ width: 1280, height: 800 });
    await gotoWithRetry(page, "/admin/settings/integrations");

    await expect(page.getByRole("heading", { name: "Commerce integration" })).toBeVisible({ timeout: 120_000 });
    await expect(page.getByRole("combobox", { name: "Commerce resource" })).toBeVisible({ timeout: 120_000 });
    await expect(page.getByRole("button", { name: "Refresh shops" })).toBeVisible({ timeout: 120_000 });
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 1280);
  });

  test("campaign dialog remains contained and closable at phone width", async ({ page }) => {
    const auth = await signInAsAdmin(page);
    skipOrFailWithoutAdmin(auth);

    await page.setViewportSize({ width: 320, height: 568 });
    await gotoWithRetry(page, "/admin/campaigns");
    const newCampaign = page.getByRole("button", { name: /New campaign/i }).first();
    await expect(newCampaign).toBeVisible({ timeout: 120_000 });
    await expect(newCampaign).toBeEnabled({ timeout: 120_000 });
    await page.waitForTimeout(250);
    await newCampaign.click();

    const dialog = page.getByRole("dialog", { name: "Create Campaign" });
    await expect(dialog).toBeVisible({ timeout: 120_000 });
    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).not.toBeNull();
    if (!dialogBox) return;
    expect(dialogBox.x).toBeGreaterThanOrEqual(0);
    expect(dialogBox.y).toBeGreaterThanOrEqual(0);
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(320);
    expect(dialogBox.y + dialogBox.height).toBeLessThanOrEqual(568);
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", 320);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("users dialog remains accessible and closable at phone width", async ({ page }) => {
    const auth = await signInAsAdmin(page);
    skipOrFailWithoutAdmin(auth);

    await page.setViewportSize({ width: 320, height: 568 });
    await gotoWithRetry(page, "/admin/users");
    const addUser = page.getByRole("button", { name: "Add User" });
    await expect(addUser).toBeVisible({ timeout: 120_000 });
    await expect(addUser).toBeEnabled({ timeout: 120_000 });
    await page.waitForTimeout(250);
    await addUser.click();

    const dialog = page.getByRole("dialog", { name: "Add User" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Full Name")).toBeVisible();
    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).not.toBeNull();
    if (!dialogBox) return;
    expect(dialogBox.x).toBeGreaterThanOrEqual(0);
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(320);
    expect(await page.locator("html")).toHaveJSProperty("scrollWidth", 320);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
