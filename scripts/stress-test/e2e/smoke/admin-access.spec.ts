import "../runtime-logs-init";
import { test, expect } from "@playwright/test";

const adminBase =
  process.env.PLAYWRIGHT_WEB_URL ?? "http://127.0.0.1:3000";

test.describe("Admin access control", () => {
  test("unauthenticated visit to /admin is redirected away from dashboard", async ({
    page,
  }) => {
    await page.goto(`${adminBase}/admin`, { waitUntil: "domcontentloaded" });
    await expect(page).not.toHaveURL(/\/admin\/(orders|inventory|pos)/, {
      timeout: 5_000,
    });
    await expect(page).toHaveURL(/signin|sign-in|callback|error|auth/i, {
      timeout: 20_000,
    });
  });

  test("admin employee API returns 401 when no session", async ({ request }) => {
    const res = await request.get(`${adminBase}/api/admin/employees`, {
      failOnStatusCode: false,
    });
    expect(res.status()).toBe(401);
    const body = await res.json().catch(() => ({}));
    expect(body).toMatchObject({ error: "unauthorized" });
  });

  test("admin integration health API returns 401 when no session", async ({ request }) => {
    const res = await request.get(`${adminBase}/api/admin/integration-health`, {
      failOnStatusCode: false,
    });
    expect(res.status()).toBe(401);
    const body = await res.json().catch(() => ({}));
    expect(body).toMatchObject({ error: "unauthorized" });
  });
});
