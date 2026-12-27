/**
 * Admin API route health smoke test.
 * Verifies every admin API route returns 401 without auth, and 200 with
 * valid staff session credentials.
 *
 * Run in isolation:
 *   pnpm exec playwright test scripts/stress-test/e2e/smoke/admin-api-health.spec.ts
 */
import "../runtime-logs-init";
import { test, expect } from "@playwright/test";
import { e2eAdminLogin } from "../helpers/admin-e2e-auth";

const base =
  process.env.PLAYWRIGHT_WEB_URL ??
  process.env.PLAYWRIGHT_BASE_URL ??
  "http://127.0.0.1:3000";

const PUBLIC_GET_ROUTES: string[] = [];

const AUTH_REQUIRED_GET_ROUTES = [
  "/api/admin/employees",
  "/api/admin/campaigns",
  "/api/admin/reviews",
  "/api/admin/segments",
  "/api/admin/integration-health",
];

const ADMIN_API_ROUTE_GROUPS: Record<string, readonly string[]> = {
  first: AUTH_REQUIRED_GET_ROUTES.slice(0, 7),
  operations: AUTH_REQUIRED_GET_ROUTES.slice(7, 12),
  health: AUTH_REQUIRED_GET_ROUTES.slice(12),
};

const selectedAdminApiRoutes =
  ADMIN_API_ROUTE_GROUPS[process.env.UVS_ADMIN_API_ROUTE_GROUP ?? ""] ?? AUTH_REQUIRED_GET_ROUTES;

test.describe("Admin API — unauthenticated requests return 401", () => {
  for (const route of selectedAdminApiRoutes) {
    test(`GET ${route} returns 401 without session`, async ({ request }) => {
      const res = await request.get(`${base}${route}`, {
        failOnStatusCode: false,
      });
      const status = res.status();
      expect(
        [401, 403].includes(status),
        `${route} without auth → expected 401/403, got ${status}`,
      ).toBeTruthy();
    });
  }
});

test.describe("Admin API — authenticated requests return 200", () => {
  for (const route of selectedAdminApiRoutes) {
    test(`GET ${route} returns 200 with valid session`, async ({ page, request }) => {
      const configured =
        process.env.E2E_ADMIN_AUTH === "1" &&
        Boolean(process.env.ADMIN_ALLOWED_EMAILS) &&
        Boolean(process.env.AUTH_SECRET);
      if (!configured) {
        if (process.env.CI_STRICT_E2E === "1" || process.env.UVS_E2E_REQUIRE_ADMIN === "1") {
          throw new Error("Admin API E2E prerequisites are missing. Configure E2E_ADMIN_AUTH, ADMIN_ALLOWED_EMAILS, AUTH_SECRET, and e2e:ensure-staff.");
        }
        test.skip(true, "Skipped: set E2E_ADMIN_AUTH=1 with ADMIN_ALLOWED_EMAILS and AUTH_SECRET after e2e:ensure-staff");
      }
      const result = await e2eAdminLogin(page);
      if (result !== "ok") {
        if (process.env.CI_STRICT_E2E === "1" || process.env.UVS_E2E_REQUIRE_ADMIN === "1") {
          throw new Error(`Admin API E2E prerequisites are missing: ${result}. Configure E2E_ADMIN_AUTH, ADMIN_ALLOWED_EMAILS, AUTH_SECRET, and e2e:ensure-staff.`);
        }
        test.skip(true, `Admin login not available: ${result}`);
        return;
      }

      const cookies = await page.context().cookies();
      const sessionCookie = cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");

      const res = await request.get(`${base}${route}`, {
        failOnStatusCode: false,
        headers: { Cookie: sessionCookie },
      });
      const status = res.status();
      expect(
        [200, 201, 204].includes(status),
        `${route} with auth → expected 200, got ${status}`,
      ).toBeTruthy();
    });
  }
});

test.describe("Admin API — public routes return 200", () => {
  for (const route of PUBLIC_GET_ROUTES) {
    test(`GET ${route} → 200`, async ({ request }) => {
      const res = await request.get(`${base}${route}`, {
        failOnStatusCode: false,
      });
      const status = res.status();
      expect(
        [200, 204].includes(status),
        `${route} → expected 200, got ${status}`,
      ).toBeTruthy();
    });
  }
});
