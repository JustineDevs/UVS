import "../runtime-logs-init";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

import { adminBase } from "../fixtures/env";
import { e2eAdminLogin } from "../helpers/admin-e2e-auth";

/**
 * Cross-app: storefront health + admin orders route behavior (auth or redirect).
 * Full order reflection requires completing checkout with seeded data; this verifies surfaces.
 */
export async function assertCrossAppHttpProbes(request: APIRequestContext): Promise<void> {
  const sf = await request.get("/api/health");
  expect(sf.ok()).toBeTruthy();

  const sop = await request.get("/api/health/sop");
  expect(sop.ok(), `/api/health/sop ${sop.status()}`).toBeTruthy();
  expect(sop.headers()["content-type"], "/api/health/sop must return JSON; a protected HTML page usually means the preview gate is blocking the probe").toMatch(/application\/json/i);
  const sopBody = (await sop.json()) as { commerceSource?: unknown };
  expect(sopBody.commerceSource).toBe("cloudflare_worker");

  const directory = await request.get("/site-map");
  expect(directory.ok(), `/site-map ${directory.status()}`).toBeTruthy();
  const directoryBody = await directory.text();
  expect(directoryBody).not.toMatch(/Application error|Unhandled Runtime Error|Internal Server Error/i);
  expect(directoryBody).toMatch(/Storefront directory|Site map/i);
  expect(directoryBody).toMatch(/Products/);
  expect(directoryBody).toMatch(
    /\/shop\/|No public products are available yet|catalog directory is temporarily unavailable/i,
  );

  const orders = await request.get(`${adminBase.replace(/\/$/, "")}/admin/orders`, {
    maxRedirects: 0,
  });
  expect([200, 302, 307, 308]).toContain(orders.status());

  const adminHealth = await request.get(`${adminBase.replace(/\/$/, "")}/api/admin/integration-health`, {
    maxRedirects: 0,
  });
  expect([401, 403]).toContain(adminHealth.status());
}

/**
 * When staff E2E auth works, open orders list and assert shell (chained admin state).
 */
export async function assertAdminOrdersShellWhenAuthenticated(page: Page): Promise<
  "ok" | "skip_no_ui" | "skip_no_env"
> {
  const login = await e2eAdminLogin(page);
  if (login !== "ok") {
    if (process.env.CI_STRICT_E2E === "1" || process.env.UVS_E2E_REQUIRE_ADMIN === "1") {
      throw new Error(`Admin E2E prerequisites are missing: ${login}. Configure E2E_ADMIN_AUTH, ADMIN_ALLOWED_EMAILS, AUTH_SECRET, and e2e:ensure-staff.`);
    }
    return login;
  }

  await page.goto(`${adminBase}/admin/orders`, {
    waitUntil: "domcontentloaded",
    timeout: 120_000,
  });
  await expect(page).not.toHaveURL(/\/sign-in(\/|$|\?)|\/api\/auth\/signin/i, {
    timeout: 15_000,
  });
  const body = await page.locator("body").innerText();
  expect(body).not.toMatch(/Application error|Unhandled Runtime Error/i);
  return "ok";
}
