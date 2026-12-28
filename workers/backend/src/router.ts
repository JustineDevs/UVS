import {
  withWorkerDatabase,
  type WorkerDatabaseEnv,
  type WorkerDatabaseRole,
  type WorkerDatabaseClient,
} from "./database.ts";
import { handleCartReconcileRequest } from "./cart-reconcile.ts";
import { handleCartMergeRequest } from "./cart-merge.ts";
import {
  enqueueWorkerWebhookRequest,
  type WorkerWebhookEnv,
} from "./webhooks.ts";
import type { OrderReadEnv } from "./orders.ts";
import {
  handleCmsAdminCategoryGapsRequest,
  handleCmsAdminCategorySyncRequest,
} from "./category-admin.ts";
import { handleAdminWorkflowTransitionRequest } from "./workflow-transition-admin.ts";
import {
  handleCmsAdminMediaDetailRequest,
  handleCmsAdminMediaDeleteRequest,
  handleCmsAdminMediaUploadRequest,
} from "./media-admin.ts";
import { handleComplianceRequest } from "./compliance.ts";
import { handleAdminReviewsRequest } from "./reviews-admin.ts";
import { handleAdminOperatorNotesRequest } from "./operator-notes-admin.ts";
import { handleAdminRolesRequest } from "./roles-admin.ts";
import { handleAdminIntegrationHealthRequest } from "./integration-health-admin.ts";
import { missingRuntimeSecrets } from "./runtime-readiness.ts";
import { handleAdminPancakeIntegrationRequest } from "./pancake-admin.ts";
import { sanitizeGatewayHeaders } from "./api-gateway.ts";
import { handleAdminProfileRequest } from "./profile-admin.ts";
import { handleAdminStorefrontMetadataRequest } from "./storefront-metadata-admin.ts";
import { handleAdminRuntimeSettingsRequest } from "./runtime-settings-admin.ts";
import {
  handleAdminEmployeesRequest,
  handleAdminEmployeePinRequest,
} from "./employees-admin.ts";
import { handleAdminCampaignsRequest } from "./campaigns-admin.ts";
import { handleAdminSegmentsRequest } from "./segments-admin.ts";
import { handlePromotionRequest } from "./promotions.ts";
import {
  handleReviewCreateRequest,
  handleReviewListRequest,
} from "./reviews.ts";
import { handleReviewMutationRequest } from "./review-mutations.ts";
import { handleCartAbandonmentRequest } from "./cart-abandonment.ts";
import {
  handleBackInStockRequest,
  handleNewsletterConfirmRequest,
  handleNewsletterRequest,
  handleNewsletterUnsubscribeRequest,
} from "./public-marketing.ts";
import type { WorkerQueue } from "./queue.ts";
import { handleWorkerCronRequest } from "./cron.ts";
import {
  handlePancakeCatalogWebhook,
  pancakeCatalogHealthError,
  handlePancakePreviewRequest,
  handlePancakeStorefrontCatalogRequest,
  handlePancakeStorefrontProductRequest,
  handlePancakeStorefrontCategoriesRequest,
  handlePancakeStorefrontFacetsRequest,
  handlePancakeAdminReconcile,
  handlePancakeBindingAdmin,
} from "./pancake-catalog.ts";
import {
  handlePancakeCheckoutPreviewRequest,
  handlePancakeOrderCreateRequest,
} from "./pancake-order.ts";
import { handleHitPayWebhookRequest } from "./hitpay.ts";
import {
  handleSimulatedOrderCancelRequest,
  persistSimulatedOrderCancellation,
} from "./stress-commerce.ts";
import {
  cacheAsideResponse,
  edgeCacheRequest,
  getWorkerEdgeCache,
  writeThroughResponse,
} from "./edge-cache.ts";
import { matchBackendRoutes } from "./route-matches.ts";
import {
  dispatchNativeRoute,
  pickNativeRouteMatches,
} from "./native-route-dispatch.ts";

export interface BackendEnv extends WorkerWebhookEnv, OrderReadEnv {
  ALLOWED_ORIGINS?: string;
  CMS_ORGANIZATION_ID?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  UVS_E2E_LOCAL?: string;
  PUBLIC_SITE_URL?: string;
  JWT_SECRET?: string;
  CMS_ADMIN_JWT_SECRET?: string;
  AUTH_SECRET?: string;
  INTERNAL_API_KEY?: string;
  SUPABASE_URL?: string;
  PANCAKE_POS_API_KEY?: string;
  PANCAKE_POS_API_URL?: string;
  PANCAKE_SHOP_ID?: string;
  PANCAKE_CATALOG_MAX_STALENESS_SECONDS?: string;
  APP_ENV?: string;
  HITPAY_API_KEY?: string;
  HITPAY_SALT?: string;
  HITPAY_API_BASE_URL?: string;
  PANCAKE_ORDER_CREATION_ENABLED?: string;
  UVS_STRESS_PROFILE?: string;
  UVS_STRESS_ALLOW_EXTERNAL_MUTATION?: string;
  UVS_STRESS_SANDBOX_ORGANIZATION_ID?: string;
  UVS_STRESS_SANDBOX_SHOP_ID?: string;
  UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED?: string;
  UVS_STRESS_SANDBOX_PERMIT?: string;
  PAYMENT_QRPH_ENABLED?: string;
  PAYMENT_CARD_ENABLED?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  SUPABASE_SECRET_KEY?: string;
  CHANNEL_WEBHOOK_SECRET?: string;
  CHANNEL_TENANT_KEY?: string;
  CHANNEL_ALLOWED_IDS?: string;
  UVS_MERCHANT_COUNTRY?: string;
  APP_HYPERDRIVE?: { connectionString: string };
  APP_READ_REPLICA_HYPERDRIVE?: { connectionString: string };
  APP_DB_URL?: string;
  COURIER_TELEMETRY_SECRET?: string;
  CRON_SECRET?: string;
  DEPLOYMENT_COMMIT_SHA?: string;
  ADMIN_STEP_UP_REQUIRED?: string;
  ADMIN_STEP_UP_SECRET?: string;
  COMMERCE_QUEUE?: WorkerQueue;
  [key: string]: unknown;
}

// Public CMS reads are requested by several page loaders at the same time.
// Coalesce only the in-flight request so a route sweep cannot stampede the
// database; completed responses are never retained in Worker memory.
type PublicReadSnapshot = {
  body: ArrayBuffer;
  headers: Headers;
  status: number;
  statusText: string;
};

const publicReadInFlight = new Map<string, Promise<PublicReadSnapshot>>();

function responseFromPublicReadSnapshot(
  snapshot: PublicReadSnapshot,
): Response {
  // Build a new response for every caller. A Response body may be tied to the
  // request that produced it in the Worker runtime and must not be shared
  // across requests, even when the body has already been read.
  return new Response(snapshot.body.slice(0), {
    headers: new Headers(snapshot.headers),
    status: snapshot.status,
    statusText: snapshot.statusText,
  });
}

export async function coalescePublicRead(
  key: string,
  operation: () => Promise<Response>,
): Promise<Response> {
  const pending = publicReadInFlight.get(key);
  if (pending) return responseFromPublicReadSnapshot(await pending);

  const promise = cacheAsideResponse(
    getWorkerEdgeCache(),
    edgeCacheRequest(`public-read:${key}`),
    operation,
  ).then(async (response) => ({
      body: await response.arrayBuffer(),
      headers: new Headers(response.headers),
      status: response.status,
      statusText: response.statusText,
    }));
  publicReadInFlight.set(key, promise);
  try {
    return responseFromPublicReadSnapshot(await promise);
  } finally {
    if (publicReadInFlight.get(key) === promise) publicReadInFlight.delete(key);
  }
}

export function publicReadKey(request: Request, env: BackendEnv): string | null {
  const url = new URL(request.url);
  if (
    url.pathname !== "/store/navigation" &&
    url.pathname !== "/store/chrome" &&
    url.pathname !== "/store/announcements" &&
    url.pathname !== "/store/experiments" &&
    !/^\/store\/pages\/[^/]+$/.test(url.pathname) &&
    !/^\/store\/categories(?:\/[^/]+)?$/.test(url.pathname) &&
    !/^\/store\/blog(?:\/[^/]+)?$/.test(url.pathname) &&
    url.pathname !== "/store/sitemap" &&
    url.pathname !== "/sitemap.xml" &&
    url.pathname !== "/store/pancake/catalog" &&
    url.pathname !== "/store/pancake/catalog/categories" &&
    url.pathname !== "/store/pancake/catalog/facets" &&
    url.pathname !== "/storefront/home" &&
    url.pathname !== "/storefront/public-metadata"
  )
    return null;
  return `${env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID ?? ""}:${url.pathname}${url.search}`;
}

function allowedOrigin(request: Request, env: BackendEnv): string | null {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

function requestId(request: Request): string {
  return request.headers.get("X-Request-ID")?.trim() || crypto.randomUUID();
}

function jsonError(error: string, id: string, status: number): Response {
  return new Response(JSON.stringify({ error, requestId: id }), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Request-ID": id,
    },
  });
}

function nativeRouteFailureCode(error: unknown): string {
  const candidate =
    error && typeof error === "object" && "code" in error
      ? error.code
      : undefined;
  return typeof candidate === "string" ? candidate : "UNKNOWN";
}

function nativeRouteFailureDetails(error: unknown): {
  errorName: string;
  errorMessage: string;
} {
  if (error instanceof Error) {
    return {
      errorName: error.name,
      errorMessage: error.message.slice(0, 160),
    };
  }
  return {
    errorName: typeof error,
    errorMessage: "non_error_failure",
  };
}

export function nativeRouteFailureResponse(
  error: unknown,
  id: string,
): Response {
  // PostgreSQL's undefined-table error means the deployed Worker schema is
  // behind the database it is connected to. Reporting that as a catalog outage
  // sends operators toward the wrong recovery path and hides the real defect.
  if (nativeRouteFailureCode(error) === "42P01") {
    return jsonError("database_schema_unavailable", id, 503);
  }
  return jsonError("catalog_unavailable", id, 503);
}

function logNativeRouteFailure(
  error: unknown,
  requestId: string,
  matches: Record<string, unknown>,
): void {
  const candidate = nativeRouteFailureCode(error);
  const errorCode = /^[0-9A-Z]{5}$/.test(candidate) ? candidate : "UNKNOWN";
  const route =
    Object.entries(matches).find(([, match]) => Boolean(match))?.[0] ??
    "unknown";
  const details = nativeRouteFailureDetails(error);
  console.error(
    JSON.stringify({
      event: "worker_native_route_failed",
      requestId,
      route,
      databaseRole: nativeDatabaseRole(matches),
      errorCode,
      ...details,
    }),
  );
}

function responseHeaders(source: Headers, origin: string | null): Headers {
  const headers = sanitizeGatewayHeaders(source, origin);
  headers.set("Cache-Control", "no-store");
  headers.set("Referrer-Policy", "no-referrer");
  return headers;
}

export function finalizeWorkerResponse(
  response: Response,
  origin: string | null,
  requestIdValue: string,
  options: { cors?: boolean } = {},
): Response {
  const headers = responseHeaders(response.headers, origin);
  headers.set("X-Request-ID", requestIdValue);
  if (options.cors && origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.append("Vary", "Origin");
  }
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}

async function executeDatabaseRoute(
  env: BackendEnv,
  origin: string | null,
  requestIdValue: string,
  unavailableError: string,
  operation: (database: WorkerDatabaseClient) => Promise<Response>,
  role: WorkerDatabaseRole = "app",
  options: { cors?: boolean } = {},
): Promise<Response> {
  try {
    const response = await withWorkerDatabase(
      env as BackendEnv & WorkerDatabaseEnv,
      operation,
      role,
    );
    return finalizeWorkerResponse(response, origin, requestIdValue, options);
  } catch {
    return jsonError(unavailableError, requestIdValue, 503);
  }
}

async function executeDualDatabaseRoute(
  env: BackendEnv,
  origin: string | null,
  requestIdValue: string,
  unavailableError: string,
  operation: (
    appDatabase: WorkerDatabaseClient,
    commerceDatabase: WorkerDatabaseClient,
  ) => Promise<Response>,
): Promise<Response> {
  try {
    const response = await withWorkerDatabase(
      env as BackendEnv & WorkerDatabaseEnv,
      (appDatabase) =>
        withWorkerDatabase(
          env as BackendEnv & WorkerDatabaseEnv,
          (commerceDatabase) => operation(appDatabase, commerceDatabase),
          "app",
        ),
      "app",
    );
    return finalizeWorkerResponse(response, origin, requestIdValue);
  } catch {
    return jsonError(unavailableError, requestIdValue, 503);
  }
}

function hasConfiguredDatabase(env: BackendEnv): boolean {
  return Boolean(env.APP_HYPERDRIVE?.connectionString || env.APP_DB_URL);
}

function hasConfiguredDatabaseForRole(
  env: BackendEnv,
  role: WorkerDatabaseRole,
): boolean {
  if (role === "app-read") {
    return Boolean(
      env.APP_READ_REPLICA_HYPERDRIVE?.connectionString ||
        env.APP_HYPERDRIVE?.connectionString ||
        env.APP_DB_URL,
    );
  }
  return Boolean(env.APP_HYPERDRIVE?.connectionString || env.APP_DB_URL);
}

export async function probeWorkerDatabaseRoles(
  env: BackendEnv,
  probe: (_: WorkerDatabaseRole) => Promise<boolean> = async (_role) => {
    if (!hasConfiguredDatabaseForRole(env, _role)) return false;
    try {
      return await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        async (database) => {
          const result = await database.query<{ ok: number | string }>(
            "SELECT 1 AS ok",
          );
          return Number(result.rows[0]?.ok) === 1;
        },
        _role,
      );
    } catch {
      return false;
    }
  },
): Promise<Record<WorkerDatabaseRole, boolean>> {
  const app = await probe("app");
  const appRead = await probe("app-read");
  return { app, "app-read": appRead };
}

export function isCatalogBindingReady(
  env: Pick<BackendEnv, "UVS_E2E_LOCAL" | "UVS_STRESS_PROFILE" | "PANCAKE_CATALOG_MAX_STALENESS_SECONDS">,
  binding: {
    reconcile_status?: string | null;
    reconcile_completed_at?: string | null;
    reconcile_last_fetched_count?: number | string | null;
  },
): boolean {
  if (pancakeCatalogHealthError(env, binding)) return false;
  return binding.reconcile_status === "completed" && Number(binding.reconcile_last_fetched_count) > 0;
}

export async function probeCatalogReadiness(
  env: BackendEnv,
  probe: (organizationId: string) => Promise<boolean> = async (organizationId) => {
    if (!hasConfiguredDatabaseForRole(env, "app-read")) return false;
    try {
      return await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        async (database) => {
          const binding = await database.query<{
            reconcile_status: string | null;
            reconcile_completed_at: string | null;
            reconcile_last_fetched_count: number | string | null;
          }>(
            `SELECT reconcile_status,reconcile_completed_at,reconcile_last_fetched_count
               FROM public.pancake_catalog_shop_bindings
              WHERE organization_id=$1
                AND enabled=true
              ORDER BY shop_id
              LIMIT 1`,
            [organizationId],
          );
          if (!binding.rows[0] || !isCatalogBindingReady(env, binding.rows[0])) return false;
          const result = await database.query(
            `SELECT 1 AS ok
               FROM public.pancake_catalog_shop_bindings b
               JOIN public.pancake_catalog_variation_projection v
                 ON v.organization_id=b.organization_id
                AND v.shop_id=b.shop_id
                AND v.binding_id=b.id
              WHERE b.organization_id=$1
                AND b.enabled=true
                AND b.reconcile_status='completed'
                AND v.available=true
                AND v.purchase_mapping='mapped'
              LIMIT 1`,
            [organizationId],
          );
          return result.rows.length > 0;
        },
        "app-read",
      );
    } catch {
      return false;
    }
  },
): Promise<boolean> {
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (!organizationId) return false;
  return probe(organizationId);
}

export function nativeDatabaseRole(
  matches: Record<string, unknown>,
): WorkerDatabaseRole {
  const readRouteKeys = [
    "cmsPageMatch",
    "navigationMatch",
    "storefrontChromeMatch",
    "experimentsMatch",
    "storefrontHomeMatch",
    "storefrontMetadataMatch",
    "announcementMatch",
    "blogListMatch",
    "blogPostMatch",
    "categoriesMatch",
    "categoryMatch",
    "sitemapMatch",
    "sitemapXmlMatch",
    "pancakeStorefrontCatalogMatch",
    "pancakeStorefrontProductMatch",
    "pancakeStorefrontCategoriesMatch",
    "pancakeStorefrontFacetsMatch",
  ];
  if (readRouteKeys.some((key) => Boolean(matches[key]))) return "app-read";
  const appRouteKeys = [
    "cmsPageMatch",
    "navigationMatch",
    "storefrontChromeMatch",
    "storefrontHomeMatch",
    "storefrontMetadataMatch",
    "announcementMatch",
    "blogListMatch",
    "blogPostMatch",
    "categoriesMatch",
    "categoryMatch",
    "sitemapMatch",
    "sitemapXmlMatch",
    "cmsAdminCreateMatch",
    "cmsAdminPageListMatch",
    "cmsAdminPageDetailMatch",
    "cmsAdminPageMutationsMatch",
    "cmsAdminUpdateMatch",
    "cmsAdminNavigationMatch",
    "cmsAdminNavigationPublishMatch",
    "cmsAdminAnnouncementMatch",
    "cmsAdminBlogMatch",
    "cmsAdminBlogBulkMatch",
    "cmsAdminBlogExportMatch",
    "cmsAdminFormSubmissionsExportMatch",
    "cmsAdminFormSubmissionsMatch",
    "cmsAdminBlogDetailMatch",
    "cmsAdminCategoryMatch",
    "cmsAdminCategorySyncMatch",
    "cmsAdminCategoryGapsMatch",
    "cmsAdminBlockPresetsMatch",
    "cmsAdminBlockPresetDetailMatch",
    "cmsAdminFormSettingsMatch",
    "cmsAdminExperimentsMatch",
    "cmsAdminExperimentCreateMatch",
    "cmsAdminExperimentDetailMatch",
    "cmsAdminComponentsMatch",
    "cmsAdminComponentDetailMatch",
    "cmsAdminRedirectsMatch",
    "cmsAdminRedirectDetailMatch",
    "cmsAdminRedirectBulkMatch",
    "cmsAdminRedirectExportMatch",
    "cmsAdminRedirectImportMatch",
    "cmsAdminRedirectResolveMatch",
    "adminStorefrontHomeMatch",
    "adminWorkflowEntitiesMatch",
    "adminWorkflowTransitionMatch",
    "cmsAdminMediaListMatch",
    "cmsAdminMediaDetailMatch",
    "customerProfileMatch",
    "customerMarketingPreferencesMatch",
    "customerOrderPreferencesMatch",
    "webhookMatch",
    "newsletterMatch",
    "newsletterConfirmMatch",
    "newsletterUnsubscribeMatch",
    "reviewListMatch",
    "reviewCreateMatch",
    "reviewMutationMatch",
    "adminEmployeesMatch",
    "adminEmployeeDetailMatch",
    "adminEmployeePinMatch",
    "adminCampaignsMatch",
    "adminCampaignDetailMatch",
    "adminCampaignExecuteMatch",
    "adminPancakeIntegrationMatch",
    "courierTelemetryMatch",
  ];
  return "app";
}

export async function handleBackendRequest(
  request: Request,
  configuredEnv: BackendEnv,
): Promise<Response> {
  const env = normalizeLocalWorkerTenant(configuredEnv);
  const id = requestId(request);
  const origin = allowedOrigin(request, env);
  const path = new URL(request.url).pathname;

  if (path.startsWith("/internal/cron/")) {
    const response = await handleWorkerCronRequest(request, env);
    const headers = responseHeaders(response.headers, origin);
    headers.set("X-Request-ID", id);
    return new Response(response.body, { status: response.status, headers });
  }
  if (
    request.method === "GET" &&
    (path === "/health" || path === "/healthz" || path === "/readyz")
  ) {
    // /health and /healthz are liveness endpoints. Only /readyz probes the
    // database roles and is suitable for dependency-aware readiness checks.
    const databaseRoles =
      path === "/readyz" ? await probeWorkerDatabaseRoles(env) : null;
    const catalogReady =
      path === "/readyz" ? await probeCatalogReadiness(env) : null;
    const missingSecrets = path === "/readyz"
      ? [
        ...missingRuntimeSecrets(env),
        ...(catalogReady === false ? ["PANCAKE_CATALOG_DATA"] : []),
      ]
      : [];
    const ready =
      path === "/health" || path === "/healthz" || (Boolean(databaseRoles?.app) && missingSecrets.length === 0 && catalogReady === true);
    const body = JSON.stringify({
      status: ready ? "ok" : "not_ready",
      runtime: "cloudflare_worker",
      database: hasConfiguredDatabase(env),
      ...(databaseRoles ? { databaseRoles } : {}),
      ...(path === "/readyz" ? {
        catalog: { ready: catalogReady === true },
        configuration: missingSecrets.length === 0 ? "ready" : "incomplete",
        missingConfigurationCount: missingSecrets.length,
        // These are configuration names only. Never include secret values in a
        // public readiness response; names make failed deploys diagnosable.
        missingConfiguration: missingSecrets,
        deployment: {
          commitSha: env.DEPLOYMENT_COMMIT_SHA?.trim() || "unknown",
        },
      } : {}),
      requestId: id,
    });
    const headers = new Headers({
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
      "X-Request-ID": id,
    });
    if (origin) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Credentials", "true");
      headers.append("Vary", "Origin");
    }
    return new Response(body, { status: ready ? 200 : 503, headers });
  }

  const routeMatches = matchBackendRoutes(request);
  const {
    cartMatch,
    cartCreateMatch,
    cartUpdateMatch,
    cartLineMatch,
    cartAddMatch,
    cartReconcileMatch,
    cartMergeMatch,
    pancakeCheckoutPreviewMatch,
    pancakeOrderCreateMatch,
    promotionMatch,
    adminPromotionCodesMatch,
    newsletterMatch,
    newsletterConfirmMatch,
    newsletterUnsubscribeMatch,
    backInStockMatch,
    reviewListMatch,
    reviewCreateMatch,
    reviewMutationMatch,
    receiptUploadMatch,
    cartAbandonmentMatch,
    webhookMatch,
    hitPayWebhookMatch,
    pancakeCatalogWebhookMatch,
    courierTelemetryMatch,
    pancakePreviewMatch,
    pancakeStorefrontCatalogMatch,
    pancakeStorefrontProductMatch,
    pancakeStorefrontCategoriesMatch,
    pancakeStorefrontFacetsMatch,
    pancakeReconcileMatch,
    pancakeBindingCollectionMatch,
    pancakeBindingDetailMatch,
    customerOrdersMatch,
    customerOrderDetailMatch,
    stressOrderCancelMatch,
    adminReviewsMatch,
    adminOperatorNotesMatch,
    adminRolesMatch,
    adminIntegrationHealthMatch,
    adminPancakeIntegrationMatch,
    adminProfileMatch,
    adminStorefrontMetadataMatch,
    adminRuntimeSettingsMatch,
    adminEmployeesMatch,
    adminEmployeeDetailMatch,
    adminEmployeePinMatch,
    adminCampaignsMatch,
    adminSegmentsMatch,
    adminCampaignDetailMatch,
    adminCampaignExecuteMatch,
    customerReceiptMatch,
    customerProfileMatch,
    customerMarketingPreferencesMatch,
    customerOrderPreferencesMatch,
    inventoryMatch,
    cmsPageMatch,
    cmsAdminCreateMatch,
    cmsAdminPageListMatch,
    cmsAdminUpdateMatch,
    cmsAdminPageDetailMatch,
    cmsAdminPageMutationsMatch,
    cmsAdminNavigationMatch,
    cmsAdminNavigationPublishMatch,
    cmsAdminAnnouncementMatch,
    cmsAdminBlogMatch,
    cmsAdminBlogBulkMatch,
    cmsAdminBlogExportMatch,
    cmsAdminFormSubmissionsExportMatch,
    cmsAdminFormSubmissionsMatch,
    cmsAdminBlogDetailMatch,
    cmsAdminCategoryMatch,
    cmsAdminCategorySyncMatch,
    cmsAdminCategoryGapsMatch,
    cmsAdminBlockPresetsMatch,
    cmsAdminBlockPresetDetailMatch,
    cmsAdminFormSettingsMatch,
    cmsAdminExperimentsMatch,
    cmsAdminExperimentCreateMatch,
    cmsAdminExperimentDetailMatch,
    cmsAdminComponentsMatch,
    cmsAdminComponentDetailMatch,
    cmsAdminRedirectsMatch,
    cmsAdminRedirectDetailMatch,
    cmsAdminRedirectBulkMatch,
    cmsAdminRedirectExportMatch,
    cmsAdminRedirectImportMatch,
    cmsAdminRedirectResolveMatch,
    adminStorefrontHomeMatch,
    adminWorkflowEntitiesMatch,
    adminWorkflowTransitionMatch,
    cmsAdminMediaListMatch,
    cmsAdminMediaUploadMatch,
    cmsAdminMediaDetailMatch,
    navigationMatch,
    storefrontChromeMatch,
    experimentsMatch,
    storefrontHomeMatch,
    storefrontMetadataMatch,
    announcementMatch,
    blogListMatch,
    blogPostMatch,
    categoriesMatch,
    categoryMatch,
    sitemapMatch,
    sitemapXmlMatch,
    complianceExportMatch,
    complianceErasureMatch,
    complianceRetentionMatch,
  } = routeMatches;
  const nativeRouteMatches = pickNativeRouteMatches(routeMatches);
  const complianceNativeMatch =
    complianceExportMatch || complianceErasureMatch || complianceRetentionMatch;
  const appOnlyNativeMatch =
    Object.values(nativeRouteMatches).some(Boolean) ||
    Boolean(cmsAdminMediaUploadMatch || cmsAdminMediaDetailMatch || false);
  if (pancakeCatalogWebhookMatch && hasConfiguredDatabaseForRole(env, "app")) {
    const requestedShopId = decodeURIComponent(pancakeCatalogWebhookMatch[1]);
    if (!env.PANCAKE_SHOP_ID?.trim()) return jsonError("pancake_shop_not_configured", id, 503);
    if (requestedShopId !== env.PANCAKE_SHOP_ID.trim()) return jsonError("pancake_shop_not_allowed", id, 403);
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_catalog_webhook_unavailable",
      (database) =>
        handlePancakeCatalogWebhook(
          request,
          database,
          requestedShopId,
          env.COMMERCE_QUEUE,
        ),
    );
  }
  if (pancakePreviewMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_catalog_preview_unavailable",
      (database) => handlePancakePreviewRequest(request, database, env),
    );
  }
  if (
    pancakeStorefrontCatalogMatch &&
    hasConfiguredDatabaseForRole(env, "app-read")
  ) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_catalog_unavailable",
      (database) =>
        handlePancakeStorefrontCatalogRequest(request, database, env),
      "app-read",
    );
  }
  if (
    pancakeStorefrontProductMatch &&
    hasConfiguredDatabaseForRole(env, "app-read")
  ) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_product_unavailable",
      (database) =>
        handlePancakeStorefrontProductRequest(
          request,
          database,
          env,
          pancakeStorefrontProductMatch[1],
        ),
      "app-read",
    );
  }
  if (
    (pancakeStorefrontCategoriesMatch || pancakeStorefrontFacetsMatch) &&
    hasConfiguredDatabaseForRole(env, "app-read")
  ) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_catalog_metadata_unavailable",
      (database) =>
        pancakeStorefrontCategoriesMatch
          ? handlePancakeStorefrontCategoriesRequest(request, database, env)
          : handlePancakeStorefrontFacetsRequest(request, database, env),
      "app-read",
    );
  }
  if (pancakeCheckoutPreviewMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_checkout_preview_unavailable",
      (database) =>
        handlePancakeCheckoutPreviewRequest(request, database, env),
    );
  }
  if (pancakeOrderCreateMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_order_unavailable",
      (database) => handlePancakeOrderCreateRequest(request, database, env),
    );
  }
  if (stressOrderCancelMatch) {
    const response = handleSimulatedOrderCancelRequest(request, stressOrderCancelMatch[1], env);
    if (response.status === 200 && hasConfiguredDatabaseForRole(env, "app")) {
      try {
        const orderId = decodeURIComponent(stressOrderCancelMatch[1]);
        await withWorkerDatabase(
          env as BackendEnv & WorkerDatabaseEnv,
          (database) => persistSimulatedOrderCancellation(
            database,
            env.DEFAULT_ORGANIZATION_ID?.trim() || "",
            orderId,
          ),
          "app",
        );
      } catch {
        return jsonError("simulated_order_cancellation_unavailable", id, 503);
      }
    }
    const headers = responseHeaders(response.headers, origin);
    headers.set("X-Request-ID", id);
    return new Response(response.body, { status: response.status, headers });
  }
  if (pancakeReconcileMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handlePancakeAdminReconcile(
            request,
            database,
            env,
            decodeURIComponent(pancakeReconcileMatch[1]),
          ),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_reconciliation_unavailable", id, 503);
    }
  }
  if (
    (pancakeBindingCollectionMatch || pancakeBindingDetailMatch) &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handlePancakeBindingAdmin(
            request,
            database,
            env,
            pancakeBindingDetailMatch
              ? decodeURIComponent(pancakeBindingDetailMatch[1])
              : undefined,
          ),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_binding_unavailable", id, 503);
    }
  }
  const crossDatabaseNativeMatch = Boolean(
    complianceNativeMatch ||
    cmsAdminCategorySyncMatch ||
    cmsAdminCategoryGapsMatch ||
    (cmsAdminMediaDetailMatch &&
      (request.method === "DELETE" ||
        new URL(request.url).searchParams.get("refs") === "1")) ||
    reviewMutationMatch ||
    receiptUploadMatch ||
    cartAbandonmentMatch ||
    reviewCreateMatch,
  );
  const splitDatabaseMisconfiguration =
    hasConfiguredDatabase(env) &&
    ((appOnlyNativeMatch && !hasConfiguredDatabaseForRole(env, "app")) ||
      (crossDatabaseNativeMatch &&
        (!hasConfiguredDatabaseForRole(env, "app") ||
          !hasConfiguredDatabaseForRole(env, "app"))));
  if (splitDatabaseMisconfiguration) {
    return jsonError("database_not_configured", id, 503);
  }
  if (hitPayWebhookMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleHitPayWebhookRequest(
          request,
          database,
          env.DEFAULT_ORGANIZATION_ID ?? "",
          env,
        ),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch (error) {
      logNativeRouteFailure(error, id, nativeRouteMatches);
      return jsonError("hitpay_webhook_unavailable", id, 503);
    }
  }
  if (webhookMatch) {
    try {
      const queuedResponse = await enqueueWorkerWebhookRequest(
        request,
        webhookMatch[1] as "pancake",
        env,
      );
      const headers = responseHeaders(queuedResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(queuedResponse.body, {
        status: queuedResponse.status,
        headers,
      });
    } catch (error) {
      logNativeRouteFailure(error, id, nativeRouteMatches);
      return jsonError("webhook_unavailable", id, 503);
    }
  }
  if (
    adminWorkflowTransitionMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "workflow_transition_unavailable",
      (database) => handleAdminWorkflowTransitionRequest(request, database, env, id),
    );
  }
  if (
    complianceNativeMatch &&
    hasConfiguredDatabaseForRole(env, "app") &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await handleComplianceRequest(request, env);
      return finalizeWorkerResponse(nativeResponse, origin, id, { cors: true });
    } catch {
      return jsonError("compliance_unavailable", id, 503);
    }
  }
  if (
    cmsAdminCategorySyncMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    return executeDualDatabaseRoute(
      env,
      origin,
      id,
      "cms_category_sync_unavailable",
      (appDatabase, commerceDatabase) =>
        handleCmsAdminCategorySyncRequest(request, appDatabase, commerceDatabase, env),
    );
  }
  if (
    cmsAdminCategoryGapsMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    return executeDualDatabaseRoute(
      env,
      origin,
      id,
      "cms_category_gaps_unavailable",
      (appDatabase, commerceDatabase) =>
        handleCmsAdminCategoryGapsRequest(request, appDatabase, commerceDatabase, env),
    );
  }
  if (adminReviewsMatch && hasConfiguredDatabaseForRole(env, "app")) {
    const reviewId =
      typeof adminReviewsMatch === "object"
        ? decodeURIComponent(adminReviewsMatch[1])
        : undefined;
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "reviews_unavailable",
      (database) =>
        handleAdminReviewsRequest(request, database, { ...env, reviewId }),
    );
  }
  if (adminOperatorNotesMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "operator_notes_unavailable",
      (database) => handleAdminOperatorNotesRequest(request, database, env),
    );
  }
  if (adminRolesMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "roles_unavailable",
      (database) => handleAdminRolesRequest(request, database, env),
    );
  }
  if (adminIntegrationHealthMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "integration_health_unavailable",
      (database) =>
        handleAdminIntegrationHealthRequest(request, database, env),
    );
  }
  if (
    adminPancakeIntegrationMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "pancake_integration_unavailable",
      (database) =>
        handleAdminPancakeIntegrationRequest(request, database, env),
    );
  }
  if (adminProfileMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "profile_unavailable",
      (database) => handleAdminProfileRequest(request, database, env),
    );
  }
  if (
    adminStorefrontMetadataMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handleAdminStorefrontMetadataRequest(request, database, env),
        "app",
      );
      if (request.method === "PUT" && nativeResponse.ok) {
        await writeThroughResponse(
          getWorkerEdgeCache(),
          edgeCacheRequest(
            `public-read:${env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID ?? ""}:/storefront/public-metadata`,
          ),
          nativeResponse,
        );
      }
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("storefront_metadata_unavailable", id, 503);
    }
  }
  if (adminRuntimeSettingsMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "runtime_settings_unavailable",
      (database) => handleAdminRuntimeSettingsRequest(request, database, env),
    );
  }
  if (
    (adminEmployeesMatch ||
      adminEmployeeDetailMatch ||
      adminEmployeePinMatch) &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "employees_unavailable",
      (database) =>
        adminEmployeePinMatch
          ? handleAdminEmployeePinRequest(
              request,
              database,
              env,
              decodeURIComponent(adminEmployeePinMatch[1]),
            )
          : handleAdminEmployeesRequest(
              request,
              database,
              env,
              adminEmployeeDetailMatch?.[1],
            ),
    );
  }
  if (
    (adminCampaignsMatch ||
      adminCampaignDetailMatch ||
      adminCampaignExecuteMatch) &&
    hasConfiguredDatabaseForRole(env, "app") &&
    (!adminCampaignExecuteMatch || hasConfiguredDatabaseForRole(env, "app"))
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (appDatabase) => {
          const run = (commerceDatabase?: WorkerDatabaseClient) =>
            handleAdminCampaignsRequest(
              request,
              appDatabase,
              commerceDatabase,
              env,
              adminCampaignExecuteMatch?.[1] ?? adminCampaignDetailMatch?.[1],
              Boolean(adminCampaignExecuteMatch),
            );
          return adminCampaignExecuteMatch
            ? withWorkerDatabase(
                env as BackendEnv & WorkerDatabaseEnv,
                run,
                "app",
              )
            : run();
        },
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("campaigns_unavailable", id, 503);
    }
  }
  if (adminSegmentsMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "segments_unavailable",
      (database) => handleAdminSegmentsRequest(request, database, env),
    );
  }
  if (cmsAdminMediaUploadMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "media_upload_unavailable",
      (database) => handleCmsAdminMediaUploadRequest(request, database, env),
      "app",
      { cors: true },
    );
  }
  if (cmsAdminMediaDetailMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "media_delete_unavailable",
      (database) =>
        request.method === "DELETE"
          ? handleCmsAdminMediaDeleteRequest(
              request,
              database,
              env,
              decodeURIComponent(cmsAdminMediaDetailMatch![1]),
            )
          : handleCmsAdminMediaDetailRequest(
              request,
              database,
              env,
              decodeURIComponent(cmsAdminMediaDetailMatch![1]),
            ),
      "app",
      { cors: true },
    );
  }
  if (promotionMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "promotion_unavailable",
      (database) => handlePromotionRequest(request, database),
    );
  }
  if (
    (newsletterMatch || newsletterConfirmMatch || newsletterUnsubscribeMatch) &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "newsletter_unavailable",
      (database) =>
        newsletterMatch
          ? handleNewsletterRequest(request, database, env)
          : newsletterConfirmMatch
            ? handleNewsletterConfirmRequest(request, database)
            : handleNewsletterUnsubscribeRequest(request, database, env),
    );
  }
  if (backInStockMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "back_in_stock_unavailable",
      (database) => handleBackInStockRequest(request, database, env),
    );
  }
  if (reviewListMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "reviews_unavailable",
      (database) => handleReviewListRequest(request, database),
    );
  }
  if (reviewMutationMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "review_mutation_unavailable",
      (database) =>
        handleReviewMutationRequest(
          request,
          database,
          {
            secret: env.JWT_SECRET,
            supabaseUrl: env.SUPABASE_URL,
            AUTH_SECRET: env.AUTH_SECRET,
          },
          reviewMutationMatch[2] as "helpful" | "report",
          decodeURIComponent(reviewMutationMatch[1]),
        ),
    );
  }
  if (cartAbandonmentMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "cart_abandonment_unavailable",
      (database) => handleCartAbandonmentRequest(request, database, env),
    );
  }
  if (
    reviewCreateMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    return executeDualDatabaseRoute(
      env,
      origin,
      id,
      "reviews_unavailable",
      (appDatabase, commerceDatabase) =>
        handleReviewCreateRequest(request, appDatabase, commerceDatabase, {
          secret: env.JWT_SECRET,
          supabaseUrl: env.SUPABASE_URL,
        }),
    );
  }
  if (cartMergeMatch) {
    if (!hasConfiguredDatabaseForRole(env, "app"))
      return jsonError("database_not_configured", id, 503);
    try {
      const nativeResponse = await handleCartMergeRequest(request, env);
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      headers.set("Referrer-Policy", "no-referrer");
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("cart_merge_unavailable", id, 503);
    }
  }
  if (cartReconcileMatch && hasConfiguredDatabaseForRole(env, "app")) {
    return executeDatabaseRoute(
      env,
      origin,
      id,
      "cart_reconciliation_unavailable",
      (database) =>
        handleCartReconcileRequest(
          request,
          database,
          env.DEFAULT_ORGANIZATION_ID,
        ),
    );
  }
  if (
    ((request.method === "GET" &&
      (pancakeStorefrontProductMatch ||
        cmsPageMatch ||
        navigationMatch ||
        storefrontChromeMatch ||
        storefrontHomeMatch ||
        storefrontMetadataMatch ||
        announcementMatch ||
        blogListMatch ||
        blogPostMatch ||
        categoriesMatch ||
        categoryMatch ||
        sitemapMatch ||
        sitemapXmlMatch ||
        cartMatch ||
        inventoryMatch ||
        customerOrdersMatch ||
        customerOrderDetailMatch ||
        customerReceiptMatch)) ||
      customerProfileMatch ||
      customerMarketingPreferencesMatch ||
      customerOrderPreferencesMatch ||
      cartLineMatch ||
      cartAddMatch ||
      cartCreateMatch ||
      cartUpdateMatch ||
      cmsAdminCreateMatch ||
      cmsAdminPageListMatch ||
      cmsAdminPageDetailMatch ||
      cmsAdminPageMutationsMatch ||
      cmsAdminUpdateMatch ||
      cmsAdminNavigationMatch ||
      cmsAdminNavigationPublishMatch ||
      cmsAdminAnnouncementMatch ||
      cmsAdminBlogMatch ||
      cmsAdminBlogBulkMatch ||
      cmsAdminBlogExportMatch ||
      cmsAdminFormSubmissionsExportMatch ||
      cmsAdminFormSubmissionsMatch ||
      cmsAdminBlogDetailMatch ||
      cmsAdminCategoryMatch ||
      cmsAdminBlockPresetsMatch ||
      cmsAdminBlockPresetDetailMatch ||
      cmsAdminFormSettingsMatch ||
      cmsAdminExperimentsMatch ||
      cmsAdminExperimentCreateMatch ||
      cmsAdminExperimentDetailMatch ||
      cmsAdminComponentsMatch ||
      cmsAdminComponentDetailMatch ||
      cmsAdminRedirectsMatch ||
      cmsAdminRedirectDetailMatch ||
      cmsAdminRedirectBulkMatch ||
      cmsAdminRedirectExportMatch ||
      cmsAdminRedirectImportMatch ||
      cmsAdminRedirectResolveMatch ||
      adminStorefrontHomeMatch ||
      adminWorkflowEntitiesMatch ||
      cmsAdminMediaListMatch ||
      webhookMatch ||
      experimentsMatch) &&
    hasConfiguredDatabaseForRole(env, nativeDatabaseRole(nativeRouteMatches)) &&
    (!webhookMatch || hasConfiguredDatabaseForRole(env, "app"))
  ) {
    try {
      const executeNativeRead = () =>
        withWorkerDatabase(
          env as BackendEnv & WorkerDatabaseEnv,
          (database) =>
            dispatchNativeRoute(
              request,
              database,
              env,
              nativeRouteMatches,
            ),
          nativeDatabaseRole(nativeRouteMatches),
        );
      const publicReadKeyValue = publicReadKey(request, env);
      const nativeResponse = publicReadKeyValue
        ? await coalescePublicRead(publicReadKeyValue, executeNativeRead)
        : await executeNativeRead();
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      headers.set("Referrer-Policy", "no-referrer");
      if (origin) {
        headers.set("Access-Control-Allow-Origin", origin);
        headers.set("Access-Control-Allow-Credentials", "true");
        headers.append("Vary", "Origin");
      }
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch (error) {
      logNativeRouteFailure(error, id, nativeRouteMatches);
      return nativeRouteFailureResponse(error, id);
    }
  }

  const requestedNativeRole = nativeDatabaseRole(nativeRouteMatches);
  const requestedNativeRoute =
    Object.values(nativeRouteMatches).some(Boolean) || complianceNativeMatch;
  if (
    requestedNativeRoute &&
    !hasConfiguredDatabaseForRole(env, requestedNativeRole)
  ) {
    return jsonError("database_not_configured", id, 503);
  }

  if (request.method === "OPTIONS") {
    if (request.headers.get("Origin") && !origin)
      return new Response("Forbidden", {
        status: 403,
        headers: { "X-Request-ID": id },
      });
    const headers = new Headers({
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type,Authorization,Idempotency-Key,X-Request-ID",
      "Access-Control-Max-Age": "600",
      "X-Request-ID": id,
    });
    if (origin) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Credentials", "true");
      headers.set("Vary", "Origin");
    }
    return new Response(null, { status: 204, headers });
  }

  return jsonError("route_not_implemented", id, 404);
}

export function normalizeLocalWorkerTenant(configuredEnv: BackendEnv): BackendEnv {
  // Local catalog projections are seeded under the preview tenant. Never let
  // a browser/CMS tenant from `.env.local` select a different catalog binding.
  // The web app may use its local admin identity, but the Worker must read the
  // same preview projection that powers the local storefront.
  const tenantEnv =
    configuredEnv.UVS_E2E_LOCAL === "1"
      ? {
          ...configuredEnv,
          CMS_ORGANIZATION_ID: "uvs-preview",
          DEFAULT_ORGANIZATION_ID: "uvs-preview",
        }
      : configuredEnv;
  const localAdminSecret = tenantEnv.UVS_E2E_LOCAL === "1"
    ? tenantEnv.JWT_SECRET?.trim()
    : undefined;
  return localAdminSecret
    ? { ...tenantEnv, CMS_ADMIN_JWT_SECRET: localAdminSecret }
    : tenantEnv;
}
