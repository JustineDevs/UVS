import assert from "node:assert/strict";
import test from "node:test";
import {
  finalizeWorkerResponse,
  handleBackendRequest,
  isCatalogBindingReady,
  normalizeLocalWorkerTenant,
  nativeDatabaseRole,
  nativeRouteFailureResponse,
  probeCatalogReadiness,
  probeWorkerDatabaseRoles,
} from "./router.ts";
import { matchCmsAdminRoutes } from "./cms-admin-route-matches.ts";
import { matchBackendRoutes } from "./route-matches.ts";
import {
  NATIVE_ROUTE_KEYS,
  pickNativeRouteMatches,
} from "./native-route-dispatch.ts";

const env = {
  ALLOWED_ORIGINS: "https://preview.uvmusicstore.shop",
};

test("routes webhook persistence to the APP database role", () => {
  assert.equal(nativeDatabaseRole({ webhookMatch: true }), "app");
});

test("local Worker profile cannot inherit the browser CMS tenant", () => {
  const normalized = normalizeLocalWorkerTenant({
    UVS_E2E_LOCAL: "1",
    CMS_ORGANIZATION_ID: "local-admin@example.com",
    DEFAULT_ORGANIZATION_ID: "local-admin@example.com",
  });
  assert.equal(normalized.CMS_ORGANIZATION_ID, "uvs-preview");
  assert.equal(normalized.DEFAULT_ORGANIZATION_ID, "uvs-preview");
});

test("Preview keeps its dedicated CMS bridge secret separate from JWT_SECRET", () => {
  const normalized = normalizeLocalWorkerTenant({
    APP_ENV: "dev",
    CMS_ADMIN_JWT_SECRET: "cms-bridge-secret",
    JWT_SECRET: "customer-token-secret",
  });
  assert.equal(normalized.CMS_ADMIN_JWT_SECRET, "cms-bridge-secret");
});

test("reports a missing Worker table as a schema outage instead of a catalog outage", async () => {
  const response = nativeRouteFailureResponse({ code: "42P01" }, "req_schema");
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    error: "database_schema_unavailable",
    requestId: "req_schema",
  });
});

test("finalizeWorkerResponse applies the shared gateway response policy", async () => {
  const response = finalizeWorkerResponse(
    new Response(JSON.stringify({ ok: true }), {
      status: 201,
      headers: {
        "Content-Type": "application/json",
        "X-Request-ID": "upstream-id",
        "Set-Cookie": "should-not-forward",
      },
    }),
    "https://preview.uvmusicstore.shop",
    "request-123",
    { cors: true },
  );

  assert.equal(response.status, 201);
  assert.equal(response.headers.get("X-Request-ID"), "request-123");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(
    response.headers.get("Access-Control-Allow-Origin"),
    "https://preview.uvmusicstore.shop",
  );
  assert.equal(response.headers.get("Access-Control-Allow-Credentials"), "true");
  assert.equal(response.headers.get("Set-Cookie"), null);
});

test("routes CMS page reads and mutation history to the APP database role", () => {
  assert.equal(nativeDatabaseRole({ cmsAdminPageListMatch: true }), "app");
  assert.equal(nativeDatabaseRole({ cmsAdminPageDetailMatch: true }), "app");
  assert.equal(nativeDatabaseRole({ cmsAdminPageMutationsMatch: true }), "app");
});

test("keeps CMS admin route matching method-aware", () => {
  const list = matchCmsAdminRoutes(
    new Request("https://worker.test/api/admin/cms/pages"),
    "/api/admin/cms/pages",
  );
  assert.equal(list.cmsAdminPageListMatch, true);
  assert.equal(list.cmsAdminCreateMatch, false);

  const update = matchCmsAdminRoutes(
    new Request("https://worker.test/admin/cms/pages/page-1", { method: "PATCH" }),
    "/admin/cms/pages/page-1",
  );
  assert.equal(update.cmsAdminUpdateMatch?.[1], "page-1");
  assert.equal(update.cmsAdminPageDetailMatch, null);
});

test("routes public storefront CMS configuration reads to the APP read role", () => {
  assert.equal(nativeDatabaseRole({ storefrontHomeMatch: true }), "app-read");
  assert.equal(nativeDatabaseRole({ storefrontMetadataMatch: true }), "app-read");
});

test("routes public Pancake catalog reads to the APP read role", () => {
  assert.equal(nativeDatabaseRole({ pancakeStorefrontCatalogMatch: true }), "app-read");
  assert.equal(nativeDatabaseRole({ pancakeStorefrontProductMatch: true }), "app-read");
  assert.equal(nativeDatabaseRole({ pancakeStorefrontCategoriesMatch: true }), "app-read");
  assert.equal(nativeDatabaseRole({ pancakeStorefrontFacetsMatch: true }), "app-read");
});

test("public storefront CMS routes fail closed through the native route gate", async () => {
  for (const path of ["/storefront/home", "/storefront/public-metadata"]) {
    const response = await handleBackendRequest(
      new Request(`https://worker.test${path}`),
      env,
    );
    assert.equal(response.status, 503, path);
    assert.equal(
      ((await response.json()) as { error: string }).error,
      "database_not_configured",
      path,
    );
  }
});

test("CMS page endpoints fail closed when APP Hyperdrive is missing", async () => {
  const paths = [
    "/api/admin/cms/pages",
    "/api/admin/cms/pages/00000000-0000-4000-8000-000000000001",
    "/api/admin/cms/pages/00000000-0000-4000-8000-000000000001/mutations",
  ];
  for (const path of paths) {
    const response = await handleBackendRequest(
      new Request(`https://worker.test${path}`),
      env,
    );
    assert.equal(response.status, 503, path);
    assert.equal(
      ((await response.json()) as { error: string }).error,
      "database_not_configured",
      path,
    );
  }
});

test("routes customer profiles to the APP database role", () => {
  assert.equal(nativeDatabaseRole({ customerProfileMatch: true }), "app");
});

test("cart mutations enter the native database gate instead of falling through to 404", async () => {
  const response = await handleBackendRequest(
    new Request("https://worker.test/store/carts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currency_code: "php", sales_channel_id: "sc-web" }),
    }),
    env,
  );
  assert.equal(response.status, 503);
  assert.equal(((await response.json()) as { error: string }).error, "database_not_configured");
});

test("native database gating is derived from the dispatcher route key set", () => {
  const cartMatches = pickNativeRouteMatches(
    matchBackendRoutes(
      new Request("https://worker.test/store/carts", { method: "POST" }),
    ),
  );
  const customerMatches = pickNativeRouteMatches(
    matchBackendRoutes(
      new Request("https://worker.test/store/customers/me/orders"),
    ),
  );

  assert.equal(cartMatches.cartCreateMatch, true);
  assert.equal(customerMatches.customerOrdersMatch, true);
  assert.equal(new Set(NATIVE_ROUTE_KEYS).size, NATIVE_ROUTE_KEYS.length);
});

test("courier telemetry is an APP-owned route and fails closed without the database", async () => {
  assert.equal(nativeDatabaseRole({ courierTelemetryMatch: true }), "app");
  const matches = pickNativeRouteMatches(
    matchBackendRoutes(
      new Request("https://worker.test/api/integrations/couriers/telemetry", { method: "POST" }),
    ),
  );
  assert.equal(matches.courierTelemetryMatch, true);
  const response = await handleBackendRequest(
    new Request("https://worker.test/api/integrations/couriers/telemetry", { method: "POST", body: "{}" }),
    { ...env, COURIER_TELEMETRY_SECRET: "telemetry-secret", DEFAULT_ORGANIZATION_ID: "uvs-preview" },
  );
  assert.equal(response.status, 503);
  assert.equal(((await response.json()) as { error: string }).error, "database_not_configured");
});

test("Pancake provider reads are APP-owned and fail closed without APP Hyperdrive", async () => {
  assert.equal(nativeDatabaseRole({ adminPancakeIntegrationMatch: true }), "app");
  const response = await handleBackendRequest(
    new Request("https://worker.test/api/admin/integrations/pancake?resource=shops"),
    env,
  );
  assert.equal(response.status, 503);
  assert.equal(((await response.json()) as { error: string }).error, "database_not_configured");
});

test("serves native worker health without an upstream runtime", async () => {
  const response = await handleBackendRequest(new Request("https://worker.test/healthz"), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ok",
    runtime: "cloudflare_worker",
    database: false,
    requestId: response.headers.get("X-Request-ID"),
  });
});

test("serves the documented health compatibility alias", async () => {
  const response = await handleBackendRequest(new Request("https://worker.test/health"), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ok",
    runtime: "cloudflare_worker",
    database: false,
    requestId: response.headers.get("X-Request-ID"),
  });
});

test("readiness requires a Hyperdrive binding", async () => {
  const response = await handleBackendRequest(new Request("https://worker.test/readyz"), env);
  assert.equal(response.status, 503);
  assert.equal(((await response.json()) as { status: string }).status, "not_ready");
});

test("readiness probes the application database role", async () => {
  const env = {
    APP_HYPERDRIVE: { connectionString: "postgres://app" },
  };
  const roles: string[] = [];
  const databaseRoles = await probeWorkerDatabaseRoles(env, async (role) => {
    roles.push(role);
    return role === "app";
  });
  assert.deepEqual(roles, ["app", "app-read"]);
  assert.deepEqual(databaseRoles, { app: true, "app-read": false });
});

test("readiness requires a completed POS catalog with a mapped variation", async () => {
  const organizations: string[] = [];
  const ready = await probeCatalogReadiness(
    { DEFAULT_ORGANIZATION_ID: "uvs-preview" },
    async (organizationId) => {
      organizations.push(organizationId);
      return true;
    },
  );
  assert.equal(ready, true);
  assert.deepEqual(organizations, ["uvs-preview"]);
  assert.equal(await probeCatalogReadiness({ DEFAULT_ORGANIZATION_ID: "" }, async () => true), false);
});

test("readiness does not report a stale POS catalog as ready", () => {
  const stale = new Date(Date.now() - 31 * 60 * 1000).toISOString();
  assert.equal(isCatalogBindingReady({}, {
    reconcile_status: "completed",
    reconcile_completed_at: stale,
    reconcile_last_fetched_count: 100,
  }), false);
  assert.equal(isCatalogBindingReady({}, {
    reconcile_status: "completed",
    reconcile_completed_at: new Date().toISOString(),
    reconcile_last_fetched_count: 100,
  }), true);
});

test("readiness fails closed when production runtime secrets are incomplete", async () => {
  const response = await handleBackendRequest(new Request("https://worker.test/readyz"), {
    APP_HYPERDRIVE: { connectionString: "postgres://app" },
    PANCAKE_ORDER_CREATION_ENABLED: "true",
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    status: "not_ready",
    runtime: "cloudflare_worker",
    database: true,
    databaseRoles: { app: false, "app-read": false },
    catalog: { ready: false },
    configuration: "incomplete",
    missingConfigurationCount: 17,
    missingConfiguration: [
      "AUTH_SECRET",
      "CMS_ADMIN_JWT_SECRET",
      "CRON_SECRET",
      "INTERNAL_API_KEY",
      "JWT_SECRET",
      "PANCAKE_POS_API_KEY",
      "PANCAKE_SHOP_ID",
      "PANCAKE_POS_API_URL",
      "RESEND_API_KEY",
      "RESEND_FROM_EMAIL",
      "SUPABASE_SECRET_KEY",
      "SUPABASE_URL",
      "HITPAY_API_KEY",
      "HITPAY_SALT",
      "PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED",
      "EXTERNAL_MUTATION_SAFETY",
      "PANCAKE_CATALOG_DATA",
    ],
    deployment: { commitSha: "unknown" },
    requestId: response.headers.get("X-Request-ID"),
  });
});

test("readiness exposes the non-secret deployment commit identity", async () => {
  const response = await handleBackendRequest(new Request("https://worker.test/readyz"), {
    APP_HYPERDRIVE: { connectionString: "postgres://app" },
    PANCAKE_ORDER_CREATION_ENABLED: "false",
    DEPLOYMENT_COMMIT_SHA: "reviewed-commit",
  });
  const body = (await response.json()) as { deployment: { commitSha: string } };
  assert.equal(body.deployment.commitSha, "reviewed-commit");
});

test("rejects unapproved CORS preflight", async () => {
  const response = await handleBackendRequest(
    new Request("https://worker.test/store/pancake/catalog", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.test" },
    }),
    env,
  );
  assert.equal(response.status, 403);
});

test("does not forward an unimplemented path to a container or origin", async () => {
  const response = await handleBackendRequest(new Request("https://worker.test/legacy/commerce-provider-path"), env);
  assert.equal(response.status, 404);
  assert.equal(((await response.json()) as { error: string }).error, "route_not_implemented");
});

test("fails closed instead of routing an APP request to a commerce origin", async () => {
  const response = await handleBackendRequest(
    new Request("https://worker.test/store/customers/me"),
    { ...env, HYPERDRIVE: { connectionString: "postgres://commerce-test" } },
  );
  assert.equal(response.status, 503);
  assert.equal(((await response.json()) as { error: string }).error, "database_not_configured");
});
