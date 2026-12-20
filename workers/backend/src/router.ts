import {
  withWorkerDatabase,
  type WorkerDatabaseEnv,
  type WorkerDatabaseRole,
  type WorkerDatabaseClient,
} from "./database.ts";
import {
  handleAddCartLineRequest,
  handleCartLineQuantityRequest,
  handleCreateCartRequest,
  handleCartUpdateRequest,
  handleCartRequest,
} from "./cart.ts";
import { handleCartReconcileRequest } from "./cart-reconcile.ts";
import { handleCartMergeRequest } from "./cart-merge.ts";
import { handleInventoryAvailabilityRequest } from "./inventory.ts";
import {
  enqueueWorkerWebhookRequest,
  type WorkerWebhookEnv,
} from "./webhooks.ts";
import {
  handleCustomerOrderDetailRequest,
  handleCustomerOrdersRequest,
  type OrderReadEnv,
} from "./orders.ts";
import { handleCustomerReceiptRequest } from "./orders.ts";
import { handleCustomerProfileRequest } from "./profile.ts";
import { handleCustomerMarketingPreferencesRequest } from "./marketing-preferences.ts";
import { handleCustomerOrderPreferencesRequest } from "./order-preferences.ts";
import { handleCmsPageRequest } from "./cms.ts";
import {
  handleStorefrontHomeRequest,
  handleStorefrontMetadataRequest,
} from "./storefront-public.ts";
import { handleNavigationRequest } from "./navigation.ts";
import { handleAnnouncementRequest } from "./announcement.ts";
import { handleBlogRequest } from "./blog.ts";
import { handleCategoryRequest } from "./category.ts";
import { handleSitemapRequest, handleSitemapXmlRequest } from "./sitemap.ts";
import {
  handleCmsAdminPageMutationsRequest,
  handleCmsAdminPageRequest,
} from "./cms-admin.ts";
import { handleCmsAdminNavigationRequest } from "./navigation-admin.ts";
import { handleCmsAdminAnnouncementRequest } from "./announcement-admin.ts";
import {
  handleCmsAdminBlogBulkRequest,
  handleCmsAdminBlogExportRequest,
  handleCmsAdminBlogRequest,
} from "./blog-admin.ts";
import {
  handleCmsAdminFormSubmissionsExportRequest,
  handleCmsAdminFormSubmissionsRequest,
} from "./forms-admin.ts";
import {
  handleCmsAdminCategoryGapsRequest,
  handleCmsAdminCategoryRequest,
  handleCmsAdminCategorySyncRequest,
} from "./category-admin.ts";
import { handleAdminBlockPresetsRequest } from "./block-presets-admin.ts";
import { handleAdminCmsFormSettingsRequest } from "./form-settings-admin.ts";
import { handleAdminCmsExperimentsRequest } from "./cms-experiments-admin.ts";
import { handleCmsExperimentsPublicRequest } from "./cms-experiments-public.ts";
import { handleAdminCmsComponentsRequest } from "./cms-components-admin.ts";
import { handleAdminCmsRedirectsRequest } from "./cms-redirects-admin.ts";
import { handleAdminStorefrontHomeRequest } from "./storefront-home-admin.ts";
import { handleAdminWorkflowEntitiesRequest } from "./workflow-admin.ts";
import { handleAdminWorkflowTransitionRequest } from "./workflow-transition-admin.ts";
import {
  handleCmsAdminMediaDetailRequest,
  handleCmsAdminMediaDeleteRequest,
  handleCmsAdminMediaListRequest,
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
  handleSimulatedCustomerOrderDetailRequest,
  handleSimulatedCustomerOrdersRequest,
  handleSimulatedOrderCancelRequest,
  persistSimulatedOrderCancellation,
  isLocalSimulatedCommerce,
} from "./stress-commerce.ts";
import {
  cacheAsideResponse,
  edgeCacheRequest,
  getWorkerEdgeCache,
  writeThroughResponse,
} from "./edge-cache.ts";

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
  PANCAKE_SHOP_ID?: string;
  APP_ENV?: string;
  HITPAY_API_KEY?: string;
  HITPAY_SALT?: string;
  HITPAY_API_BASE_URL?: string;
  PANCAKE_ORDER_CREATION_ENABLED?: string;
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

function publicReadKey(request: Request, env: BackendEnv): string | null {
  const url = new URL(request.url);
  if (
    url.pathname !== "/store/navigation" &&
    url.pathname !== "/store/announcements" &&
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

export function nativeDatabaseRole(
  matches: Record<string, unknown>,
): WorkerDatabaseRole {
  const readRouteKeys = [
    "cmsPageMatch",
    "navigationMatch",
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
    const missingSecrets = path === "/readyz" ? missingRuntimeSecrets(env) : [];
    const ready =
      path === "/health" || path === "/healthz" || (Boolean(databaseRoles?.app) && missingSecrets.length === 0);
    const body = JSON.stringify({
      status: ready ? "ok" : "not_ready",
      runtime: "cloudflare_worker",
      database: hasConfiguredDatabase(env),
      ...(databaseRoles ? { databaseRoles } : {}),
      ...(path === "/readyz" ? {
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

  const cartMatch =
    request.method === "GET" ? path.match(/^\/store\/carts\/([^/]+)$/) : null;
  const cartCreateMatch = request.method === "POST" && path === "/store/carts";
  const cartUpdateMatch =
    (request.method === "PUT" || request.method === "PATCH") &&
    path.match(/^\/store\/carts\/([^/]+)$/);
  const cartLineMatch =
    request.method === "PUT" || request.method === "PATCH"
      ? path.match(/^\/store\/carts\/([^/]+)\/line-items\/([^/]+)$/)
      : null;
  const cartAddMatch =
    request.method === "POST"
      ? path.match(/^\/store\/carts\/([^/]+)\/line-items$/)
      : null;
  const cartReconcileMatch =
    request.method === "POST" && path === "/store/cart/reconcile";
  const cartMergeMatch =
    request.method === "POST" && path === "/store/cart/merge";
  const pancakeCheckoutPreviewMatch =
    request.method === "POST" && path === "/store/checkout/preview";
  const pancakeOrderCreateMatch =
    request.method === "POST" && path === "/store/pancake/orders";
  const promotionMatch =
    ["POST", "DELETE"].includes(request.method) &&
    path === "/store/carts/promotion";
  const adminPromotionCodesMatch =
    request.method === "GET" && path === "/api/admin/promotions/codes";
  const newsletterMatch =
    request.method === "POST" && path === "/store/newsletter";
  const newsletterConfirmMatch =
    request.method === "GET" && path === "/store/newsletter/confirm";
  const newsletterUnsubscribeMatch =
    request.method === "POST" && path === "/store/newsletter/unsubscribe";
  const backInStockMatch =
    request.method === "POST" && path === "/store/back-in-stock";
  const reviewListMatch = request.method === "GET" && path === "/store/reviews";
  const reviewCreateMatch =
    request.method === "POST" && path === "/store/reviews";
  const reviewMutationMatch =
    request.method === "POST" &&
    path.match(/^\/store\/reviews\/([^/]+)\/(helpful|report)$/);
  const receiptUploadMatch =
    request.method === "POST" &&
    path === "/store/checkout/upload-payment-receipt";
  const cartAbandonmentMatch =
    request.method === "POST" && path === "/store/cart/abandonment";
  const webhookMatch =
    request.method === "POST" ? path.match(/^\/webhooks\/(pancake)$/) : null;
  const hitPayWebhookMatch =
    request.method === "POST" && path === "/webhooks/hitpay";
  const pancakeCatalogWebhookMatch =
    request.method === "POST"
      ? path.match(/^\/webhooks\/pancake-catalog\/([^/]+)$/)
      : null;
  const pancakePreviewMatch =
    request.method === "GET" && path === "/api/storefront/pancake-preview";
  const pancakeStorefrontCatalogMatch =
    request.method === "GET" && path === "/store/pancake/catalog";
  const pancakeStorefrontProductMatch =
    request.method === "GET"
      ? path.match(/^\/store\/pancake\/products\/([^/]+)$/)
      : null;
  const pancakeStorefrontCategoriesMatch =
    request.method === "GET" && path === "/store/pancake/catalog/categories";
  const pancakeStorefrontFacetsMatch =
    request.method === "GET" && path === "/store/pancake/catalog/facets";
  const pancakeReconcileMatch =
    request.method === "POST"
      ? path.match(/^\/api\/admin\/integrations\/pancake\/([^/]+)\/reconcile$/)
      : null;
  const pancakeBindingCollectionMatch =
    ["POST"].includes(request.method) &&
    path === "/api/admin/integrations/pancake/bindings";
  const pancakeBindingDetailMatch =
    request.method === "DELETE"
      ? path.match(/^\/api\/admin\/integrations\/pancake\/([^/]+)\/binding$/)
      : null;
  const customerOrdersMatch =
    request.method === "GET" && path === "/store/customers/me/orders";
  const customerOrderDetailMatch =
    request.method === "GET"
      ? path.match(/^\/store\/customers\/me\/orders\/([^/]+)$/)
      : null;
  const stressOrderCancelMatch =
    request.method === "POST"
      ? path.match(/^\/store\/stress\/orders\/([^/]+)\/cancel$/)
      : null;
  const adminReviewsMatch =
    (request.method === "GET" &&
      (path === "/api/admin/reviews" || path === "/admin/reviews")) ||
    (request.method === "PATCH" &&
      path.match(/^\/api\/admin\/reviews\/([^/]+)$/));
  const adminOperatorNotesMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/api/admin/operator-notes" || path === "/admin/operator-notes");
  const adminRolesMatch =
    request.method === "GET" &&
    (path === "/api/admin/roles" || path === "/admin/roles");
  const adminIntegrationHealthMatch =
    request.method === "GET" &&
    (path === "/api/admin/integration-health" ||
      path === "/admin/integration-health");
  const adminPancakeIntegrationMatch =
    request.method === "GET" && path === "/api/admin/integrations/pancake";
  const adminProfileMatch =
    request.method === "PATCH" &&
    (path === "/api/admin/profile" || path === "/admin/profile");
  const adminStorefrontMetadataMatch =
    ["GET", "PUT"].includes(request.method) &&
    (path === "/api/admin/storefront-public-metadata" ||
      path === "/admin/storefront-public-metadata");
  const adminRuntimeSettingsMatch =
    ["GET", "PUT"].includes(request.method) &&
    (path === "/api/admin/runtime-settings" ||
      path === "/admin/runtime-settings");
  const adminEmployeesMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/api/admin/employees" || path === "/admin/employees");
  const adminEmployeeDetailMatch = ["GET", "PATCH", "DELETE"].includes(
    request.method,
  )
    ? path.match(/^\/(?:api\/)?admin\/employees\/([^/]+)$/)
    : null;
  const adminEmployeePinMatch = ["POST", "PUT"].includes(request.method)
    ? path.match(/^\/(?:api\/)?admin\/employees\/([^/]+)\/pin$/)
    : null;
  const adminCampaignsMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/api/admin/campaigns" || path === "/admin/campaigns");
  const adminSegmentsMatch = request.method === "GET" && path === "/api/admin/segments";
  const adminCampaignDetailMatch = ["GET", "PATCH"].includes(request.method)
    ? path.match(/^\/(?:api\/)?admin\/campaigns\/([^/]+)$/)
    : null;
  const adminCampaignExecuteMatch =
    request.method === "POST"
      ? path.match(/^\/(?:api\/)?admin\/campaigns\/([^/]+)\/execute$/)
      : null;
  const customerReceiptMatch =
    request.method === "GET"
      ? path.match(/^\/store\/customers\/me\/orders\/([^/]+)\/receipt$/)
      : null;
  const customerProfileMatch =
    (request.method === "GET" || request.method === "PUT") &&
    path === "/store/customers/me";
  const customerMarketingPreferencesMatch =
    (request.method === "GET" || request.method === "PATCH") &&
    path === "/store/customers/me/marketing-preferences";
  const customerOrderPreferencesMatch =
    (request.method === "GET" || request.method === "PATCH") &&
    path === "/store/customers/me/order-preferences";
  const inventoryMatch =
    request.method === "GET"
      ? path.match(/^\/store\/inventory\/([^/]+)$/)
      : null;
  const cmsPageMatch =
    request.method === "GET" ? path.match(/^\/store\/pages\/([^/]+)$/) : null;
  const cmsAdminCreateMatch =
    request.method === "POST" &&
    (path === "/admin/cms/pages" || path === "/api/admin/cms/pages");
  const cmsAdminPageListMatch =
    request.method === "GET" &&
    (path === "/admin/cms/pages" || path === "/api/admin/cms/pages");
  const cmsAdminUpdateMatch =
    request.method === "PUT" || request.method === "PATCH"
      ? path.match(/^\/(?:api\/)?admin\/cms\/pages\/([^/]+)$/)
      : null;
  const cmsAdminPageDetailMatch = ["GET", "DELETE"].includes(request.method)
    ? path.match(/^\/(?:api\/)?admin\/cms\/pages\/([^/]+)$/)
    : null;
  const cmsAdminPageMutationsMatch =
    request.method === "GET"
      ? path.match(/^\/(?:api\/)?admin\/cms\/pages\/([^/]+)\/mutations$/)
      : null;
  const cmsAdminNavigationMatch =
    (request.method === "GET" || request.method === "PUT") &&
    (path === "/admin/cms/navigation" || path === "/api/admin/cms/navigation");
  const cmsAdminNavigationPublishMatch =
    request.method === "POST" &&
    (path === "/admin/cms/navigation/publish" ||
      path === "/api/admin/cms/navigation/publish");
  const cmsAdminAnnouncementMatch =
    ["GET", "PUT", "DELETE"].includes(request.method) &&
    (path === "/admin/cms/announcement" ||
      path === "/api/admin/cms/announcement");
  const cmsAdminBlogMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/admin/cms/blog" || path === "/api/admin/cms/blog");
  const cmsAdminBlogBulkMatch =
    request.method === "POST" &&
    (path === "/admin/cms/blog/bulk" || path === "/api/admin/cms/blog/bulk");
  const cmsAdminBlogExportMatch =
    request.method === "GET" &&
    (path === "/admin/cms/blog/export" ||
      path === "/api/admin/cms/blog/export");
  const cmsAdminFormSubmissionsExportMatch =
    request.method === "GET" &&
    (path === "/admin/cms/forms/submissions/export" ||
      path === "/api/admin/cms/forms/submissions/export");
  const cmsAdminFormSubmissionsMatch =
    (request.method === "GET" &&
      (path === "/admin/cms/forms/submissions" ||
        path === "/api/admin/cms/forms/submissions")) ||
    (request.method === "PATCH"
      ? path.match(/^\/(?:api\/)?admin\/cms\/forms\/submissions\/([^/]+)$/)
      : null);
  const cmsAdminBlogDetailMatch = ["GET", "PUT", "DELETE"].includes(
    request.method,
  )
    ? path.match(/^\/(?:api\/)?admin\/cms\/blog\/([^/]+)$/)
    : null;
  const cmsAdminCategoryMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/admin/cms/category-content" ||
      path === "/api/admin/cms/category-content");
  const cmsAdminCategorySyncMatch =
    request.method === "POST" &&
    path === "/api/admin/cms/category-content/sync-from-catalog";
  const cmsAdminCategoryGapsMatch =
    request.method === "GET" &&
    path === "/api/admin/cms/category-content/catalog-gaps";
  const cmsAdminBlockPresetsMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/admin/cms/block-presets" ||
      path === "/api/admin/cms/block-presets");
  const cmsAdminBlockPresetDetailMatch =
    request.method === "DELETE"
      ? path.match(/^\/(?:api\/)?admin\/cms\/block-presets\/([^/]+)$/)
      : null;
  const cmsAdminFormSettingsMatch =
    ["GET", "PUT"].includes(request.method) &&
    (path === "/admin/cms/forms/settings" ||
      path === "/api/admin/cms/forms/settings");
  const cmsAdminExperimentsMatch =
    request.method === "GET" &&
    (path === "/admin/cms/experiments" ||
      path === "/api/admin/cms/experiments");
  const cmsAdminExperimentCreateMatch =
    request.method === "POST" &&
    (path === "/admin/cms/experiments" ||
      path === "/api/admin/cms/experiments");
  const cmsAdminExperimentDetailMatch =
    request.method === "PUT"
      ? path.match(/^\/(?:api\/)?admin\/cms\/experiments\/([^/]+)$/)
      : null;
  const cmsAdminComponentsMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/admin/cms/components" || path === "/api/admin/cms/components");
  const cmsAdminComponentDetailMatch = [
    "GET",
    "PATCH",
    "POST",
    "DELETE",
  ].includes(request.method)
    ? path.match(/^\/(?:api\/)?admin\/cms\/components\/([^/]+)$/)
    : null;
  const cmsAdminRedirectsMatch =
    ["GET", "POST"].includes(request.method) &&
    (path === "/admin/cms/redirects" || path === "/api/admin/cms/redirects");
  const cmsAdminRedirectDetailMatch = ["PUT", "DELETE"].includes(request.method)
    ? path.match(/^\/(?:api\/)?admin\/cms\/redirects\/([^/]+)$/)
    : null;
  const cmsAdminRedirectBulkMatch =
    request.method === "PATCH" &&
    (path === "/admin/cms/redirects/bulk" ||
      path === "/api/admin/cms/redirects/bulk");
  const cmsAdminRedirectExportMatch =
    request.method === "GET" &&
    (path === "/admin/cms/redirects/export" ||
      path === "/api/admin/cms/redirects/export");
  const cmsAdminRedirectImportMatch =
    request.method === "POST" &&
    (path === "/admin/cms/redirects/import" ||
      path === "/api/admin/cms/redirects/import");
  const cmsAdminRedirectResolveMatch =
    request.method === "GET" &&
    (path === "/admin/cms/redirects/resolve" ||
      path === "/api/admin/cms/redirects/resolve");
  const adminStorefrontHomeMatch =
    ["GET", "PUT"].includes(request.method) &&
    (path === "/admin/storefront-home" ||
      path === "/api/admin/storefront-home");
  const adminWorkflowEntitiesMatch =
    request.method === "GET" &&
    /^\/(?:api\/)?admin\/workflow\/entities$/.test(path)
      ? true
      : null;
  const adminWorkflowTransitionMatch =
    request.method === "POST" &&
    /^\/(?:api\/)?admin\/workflow\/transition$/.test(path)
      ? true
      : null;
  const cmsAdminMediaListMatch =
    request.method === "GET" &&
    (path === "/admin/cms/media" || path === "/api/admin/cms/media");
  const cmsAdminMediaUploadMatch =
    request.method === "POST" &&
    (path === "/admin/cms/media" || path === "/api/admin/cms/media");
  const cmsAdminMediaDetailMatch = ["GET", "PATCH", "DELETE"].includes(
    request.method,
  )
    ? path.match(/^\/(?:api\/)?admin\/cms\/media\/([^/]+)$/)
    : null;
  const navigationMatch =
    request.method === "GET" && path === "/store/navigation";
  const experimentsMatch =
    request.method === "GET" && path === "/store/experiments";
  const storefrontHomeMatch =
    request.method === "GET" && path === "/storefront/home";
  const storefrontMetadataMatch =
    request.method === "GET" && path === "/storefront/public-metadata";
  const announcementMatch =
    request.method === "GET" && path === "/store/announcements";
  const blogListMatch = request.method === "GET" && path === "/store/blog";
  const blogPostMatch =
    request.method === "GET" ? path.match(/^\/store\/blog\/([^/]+)$/) : null;
  const categoriesMatch =
    request.method === "GET" && path === "/store/categories";
  const categoryMatch =
    request.method === "GET"
      ? path.match(/^\/store\/categories\/([^/]+)$/)
      : null;
  const sitemapMatch = request.method === "GET" && path === "/store/sitemap";
  const sitemapXmlMatch = request.method === "GET" && path === "/sitemap.xml";
  const complianceExportMatch =
    request.method === "GET" && path === "/compliance/export";
  const complianceErasureMatch =
    request.method === "POST" && path === "/compliance/erasure";
  const complianceRetentionMatch =
    request.method === "POST" &&
    path === "/compliance/retention/anonymize-addresses";
  const nativeRouteMatches = {
    cmsPageMatch,
    navigationMatch,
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
    cmsAdminCreateMatch,
    cmsAdminPageListMatch,
    cmsAdminPageDetailMatch,
    cmsAdminPageMutationsMatch,
    cmsAdminUpdateMatch,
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
    cmsAdminExperimentDetailMatch: Boolean(cmsAdminExperimentDetailMatch),
    cmsAdminComponentsMatch,
    cmsAdminComponentDetailMatch: Boolean(cmsAdminComponentDetailMatch),
    cmsAdminRedirectsMatch,
    cmsAdminRedirectDetailMatch: Boolean(cmsAdminRedirectDetailMatch),
    cmsAdminRedirectBulkMatch,
    cmsAdminRedirectExportMatch,
    cmsAdminRedirectImportMatch,
    cmsAdminRedirectResolveMatch,
    adminStorefrontHomeMatch,
    adminWorkflowEntitiesMatch,
    adminWorkflowTransitionMatch,
    cmsAdminMediaListMatch,
    cmsAdminMediaDetailMatch,
    cmsAdminMediaUploadMatch,
    adminReviewsMatch,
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
    newsletterMatch,
    newsletterConfirmMatch,
    newsletterUnsubscribeMatch,
    backInStockMatch,
    reviewListMatch,
    reviewCreateMatch,
    reviewMutationMatch: Boolean(reviewMutationMatch),
    receiptUploadMatch,
    cartAbandonmentMatch,
    customerProfileMatch,
    customerMarketingPreferencesMatch,
    customerOrderPreferencesMatch,
    webhookMatch,
    hitPayWebhookMatch,
    pancakeCatalogWebhookMatch,
    pancakePreviewMatch,
    pancakeStorefrontCatalogMatch,
    pancakeStorefrontProductMatch,
    pancakeStorefrontCategoriesMatch,
    pancakeStorefrontFacetsMatch,
    pancakeReconcileMatch,
    pancakeBindingCollectionMatch,
    pancakeBindingDetailMatch,
    promotionMatch,
  };
  const complianceNativeMatch =
    complianceExportMatch || complianceErasureMatch || complianceRetentionMatch;
  const appOnlyNativeMatch =
    Object.values(nativeRouteMatches).some(Boolean) ||
    Boolean(cmsAdminMediaUploadMatch || cmsAdminMediaDetailMatch || false);
  if (pancakeCatalogWebhookMatch && hasConfiguredDatabaseForRole(env, "app")) {
    const requestedShopId = decodeURIComponent(pancakeCatalogWebhookMatch[1]);
    if (!env.PANCAKE_SHOP_ID?.trim()) return jsonError("pancake_shop_not_configured", id, 503);
    if (requestedShopId !== env.PANCAKE_SHOP_ID.trim()) return jsonError("pancake_shop_not_allowed", id, 403);
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handlePancakeCatalogWebhook(
            request,
            database,
            requestedShopId,
            env.COMMERCE_QUEUE,
          ),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_catalog_webhook_unavailable", id, 503);
    }
  }
  if (pancakePreviewMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handlePancakePreviewRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_catalog_preview_unavailable", id, 503);
    }
  }
  if (
    pancakeStorefrontCatalogMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handlePancakeStorefrontCatalogRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_catalog_unavailable", id, 503);
    }
  }
  if (
    pancakeStorefrontProductMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handlePancakeStorefrontProductRequest(
            request,
            database,
            env,
            pancakeStorefrontProductMatch[1],
          ),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_product_unavailable", id, 503);
    }
  }
  if (
    (pancakeStorefrontCategoriesMatch || pancakeStorefrontFacetsMatch) &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          pancakeStorefrontCategoriesMatch
            ? handlePancakeStorefrontCategoriesRequest(request, database, env)
            : handlePancakeStorefrontFacetsRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_catalog_metadata_unavailable", id, 503);
    }
  }
  if (pancakeCheckoutPreviewMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handlePancakeCheckoutPreviewRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_checkout_preview_unavailable", id, 503);
    }
  }
  if (pancakeOrderCreateMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const response = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handlePancakeOrderCreateRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(response.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return jsonError("pancake_order_unavailable", id, 503);
    }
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
    hasConfiguredDatabaseForRole(env, "app") &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (appDatabase) =>
          withWorkerDatabase(
            env as BackendEnv & WorkerDatabaseEnv,
            (commerceDatabase) =>
              handleAdminWorkflowTransitionRequest(
                request,
                appDatabase,
                commerceDatabase,
                env,
                id,
              ),
            "app",
          ),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("workflow_transition_unavailable", id, 503);
    }
  }
  if (
    complianceNativeMatch &&
    hasConfiguredDatabaseForRole(env, "app") &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await handleComplianceRequest(request, env);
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
    } catch {
      return jsonError("compliance_unavailable", id, 503);
    }
  }
  if (
    cmsAdminCategorySyncMatch &&
    hasConfiguredDatabaseForRole(env, "app") &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (appDatabase) =>
          withWorkerDatabase(
            env as BackendEnv & WorkerDatabaseEnv,
            (commerceDatabase) =>
              handleCmsAdminCategorySyncRequest(
                request,
                appDatabase,
                commerceDatabase,
                env,
              ),
            "app",
          ),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("cms_category_sync_unavailable", id, 503);
    }
  }
  if (
    cmsAdminCategoryGapsMatch &&
    hasConfiguredDatabaseForRole(env, "app") &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (appDatabase) =>
          withWorkerDatabase(
            env as BackendEnv & WorkerDatabaseEnv,
            (commerceDatabase) =>
              handleCmsAdminCategoryGapsRequest(
                request,
                appDatabase,
                commerceDatabase,
                env,
              ),
            "app",
          ),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("cms_category_gaps_unavailable", id, 503);
    }
  }
  if (adminReviewsMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const reviewId =
        typeof adminReviewsMatch === "object"
          ? decodeURIComponent(adminReviewsMatch[1])
          : undefined;
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handleAdminReviewsRequest(request, database, { ...env, reviewId }),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("reviews_unavailable", id, 503);
    }
  }
  if (adminOperatorNotesMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleAdminOperatorNotesRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("operator_notes_unavailable", id, 503);
    }
  }
  if (adminRolesMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleAdminRolesRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("roles_unavailable", id, 503);
    }
  }
  if (adminIntegrationHealthMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handleAdminIntegrationHealthRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("integration_health_unavailable", id, 503);
    }
  }
  if (
    adminPancakeIntegrationMatch &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handleAdminPancakeIntegrationRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("pancake_integration_unavailable", id, 503);
    }
  }
  if (adminProfileMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleAdminProfileRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("profile_unavailable", id, 503);
    }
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
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleAdminRuntimeSettingsRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("runtime_settings_unavailable", id, 503);
    }
  }
  if (
    (adminEmployeesMatch ||
      adminEmployeeDetailMatch ||
      adminEmployeePinMatch) &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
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
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("employees_unavailable", id, 503);
    }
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
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleAdminSegmentsRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, { status: nativeResponse.status, headers });
    } catch {
      return jsonError("segments_unavailable", id, 503);
    }
  }
  if (cmsAdminMediaUploadMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleCmsAdminMediaUploadRequest(request, database, env),
        "app",
      );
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
    } catch {
      return jsonError("media_upload_unavailable", id, 503);
    }
  }
  if (cmsAdminMediaDetailMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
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
      );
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
    } catch {
      return jsonError("media_delete_unavailable", id, 503);
    }
  }
  if (promotionMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handlePromotionRequest(request, database),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("promotion_unavailable", id, 503);
    }
  }
  if (
    (newsletterMatch || newsletterConfirmMatch || newsletterUnsubscribeMatch) &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          newsletterMatch
            ? handleNewsletterRequest(request, database, env)
            : newsletterConfirmMatch
              ? handleNewsletterConfirmRequest(request, database)
              : handleNewsletterUnsubscribeRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("newsletter_unavailable", id, 503);
    }
  }
  if (backInStockMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (appDatabase) => handleBackInStockRequest(request, appDatabase, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("back_in_stock_unavailable", id, 503);
    }
  }
  if (reviewListMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleReviewListRequest(request, database),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("reviews_unavailable", id, 503);
    }
  }
  if (reviewMutationMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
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
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("review_mutation_unavailable", id, 503);
    }
  }
  if (cartAbandonmentMatch && hasConfiguredDatabaseForRole(env, "app")) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) => handleCartAbandonmentRequest(request, database, env),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("cart_abandonment_unavailable", id, 503);
    }
  }
  if (
    reviewCreateMatch &&
    hasConfiguredDatabaseForRole(env, "app") &&
    hasConfiguredDatabaseForRole(env, "app")
  ) {
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (appDatabase) =>
          withWorkerDatabase(
            env as BackendEnv & WorkerDatabaseEnv,
            (commerceDatabase) =>
              handleReviewCreateRequest(
                request,
                appDatabase,
                commerceDatabase,
                {
                  secret: env.JWT_SECRET,
                  supabaseUrl: env.SUPABASE_URL,
                },
              ),
            "app",
          ),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("reviews_unavailable", id, 503);
    }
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
    try {
      const nativeResponse = await withWorkerDatabase(
        env as BackendEnv & WorkerDatabaseEnv,
        (database) =>
          handleCartReconcileRequest(
            request,
            database,
            env.DEFAULT_ORGANIZATION_ID,
          ),
        "app",
      );
      const headers = responseHeaders(nativeResponse.headers, origin);
      headers.set("X-Request-ID", id);
      return new Response(nativeResponse.body, {
        status: nativeResponse.status,
        headers,
      });
    } catch {
      return jsonError("cart_reconciliation_unavailable", id, 503);
    }
  }
  if (
    ((request.method === "GET" &&
      (pancakeStorefrontProductMatch ||
        cmsPageMatch ||
        navigationMatch ||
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
          async (database) =>
            cmsAdminFormSubmissionsExportMatch
              ? handleCmsAdminFormSubmissionsExportRequest(
                  request,
                  database,
                  env,
                )
              : cmsAdminFormSubmissionsMatch
                ? handleCmsAdminFormSubmissionsRequest(
                    request,
                    database,
                    env,
                    typeof cmsAdminFormSubmissionsMatch === "object"
                      ? decodeURIComponent(cmsAdminFormSubmissionsMatch[1])
                      : undefined,
                  )
                : cmsAdminBlogExportMatch
                  ? handleCmsAdminBlogExportRequest(request, database, env)
                  : cmsAdminBlogBulkMatch
                    ? handleCmsAdminBlogBulkRequest(request, database, env)
                    : cmsAdminBlogMatch
                      ? handleCmsAdminBlogRequest(request, database, env)
                      : cmsAdminBlogDetailMatch
                        ? handleCmsAdminBlogRequest(
                            request,
                            database,
                            env,
                            decodeURIComponent(cmsAdminBlogDetailMatch[1]),
                          )
                        : cmsAdminCategoryMatch
                          ? handleCmsAdminCategoryRequest(
                              request,
                              database,
                              env,
                            )
                          : cmsAdminBlockPresetsMatch
                            ? handleAdminBlockPresetsRequest(
                                request,
                                database,
                                env,
                              )
                            : cmsAdminBlockPresetDetailMatch
                              ? handleAdminBlockPresetsRequest(
                                  request,
                                  database,
                                  env,
                                  decodeURIComponent(
                                    cmsAdminBlockPresetDetailMatch[1],
                                  ),
                                )
                              : cmsAdminFormSettingsMatch
                                ? handleAdminCmsFormSettingsRequest(
                                    request,
                                    database,
                                    env,
                                  )
                                : cmsAdminExperimentsMatch ||
                                    cmsAdminExperimentCreateMatch
                                  ? handleAdminCmsExperimentsRequest(
                                      request,
                                      database,
                                      env,
                                    )
                                  : cmsAdminExperimentDetailMatch
                                    ? handleAdminCmsExperimentsRequest(
                                        request,
                                        database,
                                        env,
                                        decodeURIComponent(
                                          cmsAdminExperimentDetailMatch[1],
                                        ),
                                      )
                                    : cmsAdminComponentsMatch
                                      ? handleAdminCmsComponentsRequest(
                                          request,
                                          database,
                                          env,
                                        )
                                      : cmsAdminComponentDetailMatch
                                        ? handleAdminCmsComponentsRequest(
                                            request,
                                            database,
                                            env,
                                            decodeURIComponent(
                                              cmsAdminComponentDetailMatch[1],
                                            ),
                                          )
                                        : cmsAdminRedirectsMatch ||
                                            cmsAdminRedirectDetailMatch ||
                                            cmsAdminRedirectBulkMatch ||
                                            cmsAdminRedirectExportMatch ||
                                            cmsAdminRedirectImportMatch ||
                                            cmsAdminRedirectResolveMatch
                                          ? handleAdminCmsRedirectsRequest(
                                              request,
                                              database,
                                              env,
                                            )
                                          : adminStorefrontHomeMatch
                                            ? handleAdminStorefrontHomeRequest(
                                                request,
                                                database,
                                                env,
                                              )
                                            : adminWorkflowEntitiesMatch
                                              ? handleAdminWorkflowEntitiesRequest(
                                                  request,
                                                  database,
                                                  env,
                                                )
                                              : cmsAdminMediaListMatch
                                                ? handleCmsAdminMediaListRequest(
                                                    request,
                                                    database,
                                                    env,
                                                  )
                                                : cmsAdminAnnouncementMatch
                                                  ? handleCmsAdminAnnouncementRequest(
                                                      request,
                                                      database,
                                                      env,
                                                    )
                                                  : cmsAdminNavigationMatch
                                                    ? handleCmsAdminNavigationRequest(
                                                        request,
                                                        database,
                                                        env,
                                                      )
                                                    : cmsAdminNavigationPublishMatch
                                                      ? handleCmsAdminNavigationRequest(
                                                          request,
                                                          database,
                                                          env,
                                                          true,
                                                        )
                                                      : cmsAdminPageMutationsMatch
                                                        ? handleCmsAdminPageMutationsRequest(
                                                            request,
                                                            database,
                                                            env,
                                                            decodeURIComponent(
                                                              cmsAdminPageMutationsMatch[1],
                                                            ),
                                                          )
                                                        : cmsAdminPageDetailMatch
                                                          ? handleCmsAdminPageRequest(
                                                              request,
                                                              database,
                                                              env,
                                                              decodeURIComponent(
                                                                cmsAdminPageDetailMatch[1],
                                                              ),
                                                            )
                                                          : cmsAdminPageListMatch
                                                            ? handleCmsAdminPageRequest(
                                                                request,
                                                                database,
                                                                env,
                                                              )
                                                            : cmsAdminCreateMatch
                                                              ? handleCmsAdminPageRequest(
                                                                  request,
                                                                  database,
                                                                  env,
                                                                )
                                                              : cmsAdminUpdateMatch
                                                                ? handleCmsAdminPageRequest(
                                                                    request,
                                                                    database,
                                                                    env,
                                                                    decodeURIComponent(
                                                                      cmsAdminUpdateMatch[1],
                                                                    ),
                                                                  )
                                                                : pancakeStorefrontProductMatch
                                                                  ? handlePancakeStorefrontProductRequest(
                                                                      request,
                                                                      database,
                                                                      env,
                                                                      decodeURIComponent(
                                                                        pancakeStorefrontProductMatch[1],
                                                                      ),
                                                                    )
                                                                  : cartMatch
                                                                    ? handleCartRequest(
                                                                        request,
                                                                        database,
                                                                        decodeURIComponent(
                                                                          cartMatch[1],
                                                                        ),
                                                                      )
                                                                    : inventoryMatch
                                                                      ? handleInventoryAvailabilityRequest(
                                                                          request,
                                                                          database,
                                                                          decodeURIComponent(
                                                                            inventoryMatch[1],
                                                                          ),
                                                                          {
                                                                            organizationId:
                                                                              env.DEFAULT_ORGANIZATION_ID ??
                                                                              env.CMS_ORGANIZATION_ID,
                                                                            shopId: env.PANCAKE_SHOP_ID,
                                                                          },
                                                                        )
                                                                      : cartLineMatch
                                                                        ? handleCartLineQuantityRequest(
                                                                            request,
                                                                            database,
                                                                            decodeURIComponent(
                                                                              cartLineMatch[1],
                                                                            ),
                                                                            decodeURIComponent(
                                                                              cartLineMatch[2],
                                                                            ),
                                                                          )
                                                                        : cartAddMatch
                                                                          ? handleAddCartLineRequest(
                                                                              request,
                                                                              database,
                                                                              decodeURIComponent(
                                                                                cartAddMatch[1],
                                                                              ),
                                                                            )
                                                                          : cartCreateMatch
                                                                            ? handleCreateCartRequest(
                                                                                request,
                                                                                database,
                                                                              )
                                                                            : cartUpdateMatch
                                                                              ? handleCartUpdateRequest(
                                                                                  request,
                                                                                  database,
                                                                                  decodeURIComponent(
                                                                                    cartUpdateMatch[1],
                                                                                  ),
                                                                                )
                                                                              : customerOrdersMatch
                                                                                ? isLocalSimulatedCommerce(
                                                                                    env,
                                                                                  )
                                                                                  ? handleSimulatedCustomerOrdersRequest(
                                                                                      request,
                                                                                      env,
                                                                                    )
                                                                                  : handleCustomerOrdersRequest(
                                                                                      request,
                                                                                      database,
                                                                                      env,
                                                                                    )
                                                                                : customerReceiptMatch
                                                                                  ? handleCustomerReceiptRequest(
                                                                                      request,
                                                                                      database,
                                                                                      env,
                                                                                      decodeURIComponent(
                                                                                        customerReceiptMatch[1],
                                                                                      ),
                                                                                    )
                                                                                  : customerOrderDetailMatch
                                                                                    ? isLocalSimulatedCommerce(
                                                                                        env,
                                                                                      )
                                                                                      ? handleSimulatedCustomerOrderDetailRequest(
                                                                                          request,
                                                                                          env,
                                                                                          customerOrderDetailMatch[1],
                                                                                        )
                                                                                      : handleCustomerOrderDetailRequest(
                                                                                          request,
                                                                                          database,
                                                                                          env,
                                                                                          decodeURIComponent(
                                                                                            customerOrderDetailMatch[1],
                                                                                          ),
                                                                                        )
                                                                                    : customerMarketingPreferencesMatch
                                                                                      ? handleCustomerMarketingPreferencesRequest(
                                                                                          request,
                                                                                          database,
                                                                                          env,
                                                                                        )
                                                                                      : customerOrderPreferencesMatch
                                                                                        ? handleCustomerOrderPreferencesRequest(
                                                                                            request,
                                                                                            database,
                                                                                            env,
                                                                                          )
                                                                                        : customerProfileMatch
                                                                                          ? handleCustomerProfileRequest(
                                                                                              request,
                                                                                              database,
                                                                                              env,
                                                                                            )
                                                                                          : sitemapXmlMatch
                                                                                            ? handleSitemapXmlRequest(
                                                                                                request,
                                                                                                database,
                                                                                                env.CMS_ORGANIZATION_ID ??
                                                                                                  env.DEFAULT_ORGANIZATION_ID,
                                                                                                env.PUBLIC_SITE_URL,
                                                                                              )
                                                                                            : sitemapMatch
                                                                                              ? handleSitemapRequest(
                                                                                                  request,
                                                                                                  database,
                                                                                                  env.CMS_ORGANIZATION_ID ??
                                                                                                    env.DEFAULT_ORGANIZATION_ID,
                                                                                                )
                                                                                              : categoriesMatch
                                                                                                ? handleCategoryRequest(
                                                                                                    request,
                                                                                                    database,
                                                                                                    env.CMS_ORGANIZATION_ID ??
                                                                                                      env.DEFAULT_ORGANIZATION_ID,
                                                                                                  )
                                                                                                : categoryMatch
                                                                                                  ? handleCategoryRequest(
                                                                                                      request,
                                                                                                      database,
                                                                                                      env.CMS_ORGANIZATION_ID ??
                                                                                                        env.DEFAULT_ORGANIZATION_ID,
                                                                                                      decodeURIComponent(
                                                                                                        categoryMatch[1],
                                                                                                      ),
                                                                                                    )
                                                                                                  : blogListMatch
                                                                                                    ? handleBlogRequest(
                                                                                                        request,
                                                                                                        database,
                                                                                                        env.CMS_ORGANIZATION_ID ??
                                                                                                          env.DEFAULT_ORGANIZATION_ID,
                                                                                                      )
                                                                                                    : blogPostMatch
                                                                                                      ? handleBlogRequest(
                                                                                                          request,
                                                                                                          database,
                                                                                                          env.CMS_ORGANIZATION_ID ??
                                                                                                            env.DEFAULT_ORGANIZATION_ID,
                                                                                                          decodeURIComponent(
                                                                                                            blogPostMatch[1],
                                                                                                          ),
                                                                                                        )
                                                                                                      : storefrontMetadataMatch
                                                                                                        ? handleStorefrontMetadataRequest(
                                                                                                            request,
                                                                                                            database,
                                                                                                          )
                                                                                                        : storefrontHomeMatch
                                                                                                          ? handleStorefrontHomeRequest(
                                                                                                              request,
                                                                                                              database,
                                                                                                              env.CMS_ORGANIZATION_ID ??
                                                                                                                env.DEFAULT_ORGANIZATION_ID,
                                                                                                            )
                                                                                                          : announcementMatch
                                                                                                            ? handleAnnouncementRequest(
                                                                                                                request,
                                                                                                                database,
                                                                                                                env.CMS_ORGANIZATION_ID ??
                                                                                                                  env.DEFAULT_ORGANIZATION_ID,
                                                                                                              )
                                                                                                              : navigationMatch
                                                                                                              ? handleNavigationRequest(
                                                                                                                  request,
                                                                                                                  database,
                                                                                                                  env.CMS_ORGANIZATION_ID ??
                                                                                                                    env.DEFAULT_ORGANIZATION_ID,
                                                                                                                  )
                                                                                                              : experimentsMatch
                                                                                                                ? handleCmsExperimentsPublicRequest(
                                                                                                                    request,
                                                                                                                    database,
                                                                                                                    env.CMS_ORGANIZATION_ID ??
                                                                                                                      env.DEFAULT_ORGANIZATION_ID,
                                                                                                                  )
                                                                                                              : cmsPageMatch
                                                                                                                ? handleCmsPageRequest(
                                                                                                                    request,
                                                                                                                    database,
                                                                                                                    decodeURIComponent(
                                                                                                                      cmsPageMatch[1],
                                                                                                                    ),
                                                                                                                    env.CMS_ORGANIZATION_ID ??
                                                                                                                      env.DEFAULT_ORGANIZATION_ID,
                                                                                                                  )
                                                                                                                : new Response(
                                                                                                                    "Not Found",
                                                                                                                    {
                                                                                                                      status: 404,
                                                                                                                    },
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
  const canonicalAdminSecret = tenantEnv.JWT_SECRET?.trim();
  return canonicalAdminSecret
    ? { ...tenantEnv, CMS_ADMIN_JWT_SECRET: canonicalAdminSecret }
    : tenantEnv;
}
