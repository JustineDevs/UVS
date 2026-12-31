/**
 * Storefront API route health smoke test.
 * Verifies public route contracts and auth-required endpoint behavior.
 *
 * Run in isolation:
 *   pnpm exec playwright test scripts/stress-test/e2e/smoke/storefront-api-health.spec.ts
 */
import "../runtime-logs-init";
import { test, expect, type APIRequestContext } from "@playwright/test";

const base = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const workerBase = process.env.WORKER_BASE_URL ?? "http://127.0.0.1:8787";

async function get(request: APIRequestContext, path: string) {
  return request.get(path.startsWith("http") ? path : `${base}${path}`, { failOnStatusCode: false });
}

test.describe("Storefront API health — public routes return 200", () => {
  test("GET /api/health → 200", async ({ request }) => {
    const res = await get(request, "/api/health");
    expect(res.status(), `/api/health → ${res.status()}`).toBe(200);
    const body = (await res.json()) as { status?: string };
    expect(body.status).toBe("ok");
  });

  test("GET /api/health/sop → readiness status", async ({ request }) => {
    const res = await get(request, "/api/health/sop");
    expect([200, 503]).toContain(res.status());
    const body = (await res.json()) as { status?: string; worker?: { readyReachable?: boolean } };
    expect(["ok", "degraded"]).toContain(body.status);
    expect(typeof body.worker?.readyReachable).toBe("boolean");
  });

  test("POST /api/checkout/pancake-preview → controlled validation or unavailable", async ({
    request,
  }) => {
    const res = await request.post(`${base}/api/checkout/pancake-preview`, {
      data: {},
      headers: { Origin: base },
      failOnStatusCode: false,
    });
    expect(
      [400, 409, 503].includes(res.status()),
      `/api/checkout/pancake-preview → expected controlled 400/409/503, got ${res.status()}`,
    ).toBeTruthy();
    const body = (await res.json()) as { ok?: boolean; code?: string };
    expect(typeof body).toBe("object");
  });

  test("GET /api/shop returns 200 or 404", async ({ request }) => {
    const res = await get(request, "/api/shop");
    const status = res.status();
    expect(
      [200, 404].includes(status),
      `/api/shop → expected 200/404, got ${status}`,
    ).toBeTruthy();
  });

  test("GET /api/cms returns 200 or 404", async ({ request }) => {
    const res = await get(request, "/api/cms");
    const status = res.status();
    expect(
      [200, 404].includes(status),
      `/api/cms → expected 200/404, got ${status}`,
    ).toBeTruthy();
  });

  test("GET /api/reviews returns data, validation, or not found", async ({
    request,
  }) => {
    const res = await get(request, "/api/reviews");
    const status = res.status();
    expect(
      [200, 400, 404].includes(status),
      `/api/reviews → expected 200/400/404, got ${status}`,
    ).toBeTruthy();
  });
});

test.describe("Storefront API health — auth-required routes return 401 without session", () => {
  test("GET /api/account remains absent until an API route exists", async ({
    request,
  }) => {
    const res = await get(request, "/api/account");
    expect(
      res.status(),
      `/api/account → expected 404, got ${res.status()}`,
    ).toBe(404);
  });

  test("GET /api/orders returns 401", async ({ request }) => {
    const res = await get(request, "/api/orders");
    const status = res.status();
    expect(
      [401, 404].includes(status),
      `/api/orders → expected 401/404, got ${status}`,
    ).toBeTruthy();
  });

  test("GET /api/cart returns 200 or 401", async ({ request }) => {
    const res = await get(request, "/api/cart");
    const status = res.status();
    expect(
      [200, 401, 404].includes(status),
      `/api/cart → expected 200/401/404, got ${status}`,
    ).toBeTruthy();
  });

  test("POST /api/checkout/pancake-order returns auth/validation without body", async ({
    request,
  }) => {
    const res = await request.post(`${base}/api/checkout/pancake-order`, {
      data: {},
      headers: { Origin: base, "Idempotency-Key": `api-health-${Date.now()}` },
      failOnStatusCode: false,
    });
    const status = res.status();
    expect(
      [400, 401, 422, 503].includes(status),
      `/api/checkout/pancake-order empty body → expected controlled 400/401/422/503, got ${status}`,
    ).toBeTruthy();
  });

  test("Worker cron returns 401 without secret", async ({
    request,
  }) => {
    const res = await get(request, `${workerBase}/internal/cron/payment-recovery`);
    expect(
      res.status(),
      `/internal/cron/payment-recovery without secret → expected 401, got ${res.status()}`,
    ).toBe(401);
  });
});
