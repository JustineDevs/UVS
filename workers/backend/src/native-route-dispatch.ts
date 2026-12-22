import type { WorkerDatabaseClient } from "./database.ts";
import type { BackendEnv } from "./router.ts";
import { handleCartRequest, handleCartLineQuantityRequest, handleCreateCartRequest, handleCartUpdateRequest, handleAddCartLineRequest } from "./cart.ts";
import { handleInventoryAvailabilityRequest } from "./inventory.ts";
import { handleCustomerOrderDetailRequest, handleCustomerOrdersRequest, handleCustomerReceiptRequest } from "./orders.ts";
import { handleCustomerProfileRequest } from "./profile.ts";
import { handleCustomerMarketingPreferencesRequest } from "./marketing-preferences.ts";
import { handleCustomerOrderPreferencesRequest } from "./order-preferences.ts";
import { handleCmsPageRequest } from "./cms.ts";
import { handleStorefrontChromeRequest, handleStorefrontHomeRequest, handleStorefrontMetadataRequest } from "./storefront-public.ts";
import { handleNavigationRequest } from "./navigation.ts";
import { handleAnnouncementRequest } from "./announcement.ts";
import { handleBlogRequest } from "./blog.ts";
import { handleCategoryRequest } from "./category.ts";
import { handleSitemapRequest, handleSitemapXmlRequest } from "./sitemap.ts";
import { handleCmsAdminPageMutationsRequest, handleCmsAdminPageRequest } from "./cms-admin.ts";
import { handleCmsAdminNavigationRequest } from "./navigation-admin.ts";
import { handleCmsAdminAnnouncementRequest } from "./announcement-admin.ts";
import { handleCmsAdminBlogBulkRequest, handleCmsAdminBlogExportRequest, handleCmsAdminBlogRequest } from "./blog-admin.ts";
import { handleCmsAdminFormSubmissionsExportRequest, handleCmsAdminFormSubmissionsRequest } from "./forms-admin.ts";
import { handleCmsAdminCategoryRequest } from "./category-admin.ts";
import { handleAdminBlockPresetsRequest } from "./block-presets-admin.ts";
import { handleAdminCmsFormSettingsRequest } from "./form-settings-admin.ts";
import { handleAdminCmsExperimentsRequest } from "./cms-experiments-admin.ts";
import { handleCmsExperimentsPublicRequest } from "./cms-experiments-public.ts";
import { handleAdminCmsComponentsRequest } from "./cms-components-admin.ts";
import { handleAdminCmsRedirectsRequest } from "./cms-redirects-admin.ts";
import { handleAdminStorefrontHomeRequest } from "./storefront-home-admin.ts";
import { handleAdminWorkflowEntitiesRequest } from "./workflow-admin.ts";
import { handleCmsAdminMediaListRequest } from "./media-admin.ts";
import { isLocalSimulatedCommerce, handleSimulatedCustomerOrderDetailRequest, handleSimulatedCustomerOrdersRequest } from "./stress-commerce.ts";
import { handlePancakeStorefrontProductRequest } from "./pancake-catalog.ts";
import { handleCourierTelemetryRequest } from "./courier-telemetry.ts";
import { matchBackendRoutes } from "./route-matches.ts";

type NativeRouteMatches = Partial<ReturnType<typeof matchBackendRoutes>>;

/**
 * Route matches that are allowed to enter the native database gate.
 *
 * Keep this list next to the native dispatcher so route recognition and
 * database dispatch cannot silently drift apart in router.ts. Some entries
 * are handled by an earlier provider-specific branch, but still belong here
 * because they are native-owned routes and must fail closed when their
 * database role is unavailable.
 */
export const NATIVE_ROUTE_KEYS = [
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
  "cmsAdminMediaUploadMatch",
  "adminReviewsMatch",
  "adminRolesMatch",
  "adminIntegrationHealthMatch",
  "adminPancakeIntegrationMatch",
  "adminProfileMatch",
  "adminStorefrontMetadataMatch",
  "adminRuntimeSettingsMatch",
  "adminEmployeesMatch",
  "adminEmployeeDetailMatch",
  "adminEmployeePinMatch",
  "adminCampaignsMatch",
  "adminSegmentsMatch",
  "adminCampaignDetailMatch",
  "adminCampaignExecuteMatch",
  "newsletterMatch",
  "newsletterConfirmMatch",
  "newsletterUnsubscribeMatch",
  "backInStockMatch",
  "reviewListMatch",
  "reviewCreateMatch",
  "reviewMutationMatch",
  "receiptUploadMatch",
  "cartAbandonmentMatch",
  "customerProfileMatch",
  "customerMarketingPreferencesMatch",
  "customerOrderPreferencesMatch",
  "webhookMatch",
  "hitPayWebhookMatch",
  "pancakeCatalogWebhookMatch",
  "courierTelemetryMatch",
  "pancakePreviewMatch",
  "pancakeStorefrontCatalogMatch",
  "pancakeStorefrontProductMatch",
  "pancakeStorefrontCategoriesMatch",
  "pancakeStorefrontFacetsMatch",
  "cartMatch",
  "cartCreateMatch",
  "cartUpdateMatch",
  "cartLineMatch",
  "cartAddMatch",
  "inventoryMatch",
  "customerOrdersMatch",
  "customerOrderDetailMatch",
  "customerReceiptMatch",
  "pancakeReconcileMatch",
  "pancakeBindingCollectionMatch",
  "pancakeBindingDetailMatch",
  "promotionMatch",
] as const satisfies readonly (keyof ReturnType<typeof matchBackendRoutes>)[];

export function pickNativeRouteMatches(
  matches: ReturnType<typeof matchBackendRoutes>,
): NativeRouteMatches {
  return Object.fromEntries(
    NATIVE_ROUTE_KEYS.map((key) => [key, matches[key]]),
  ) as NativeRouteMatches;
}

const decode = (value: string) => decodeURIComponent(value);

/**
 * Dispatch database-backed native routes in precedence order.
 *
 * Route recognition and database lifecycle remain in router.ts. Keeping the
 * handler selection here makes adding a route a local change and prevents the
 * request lifecycle from becoming a nested conditional expression.
 */
export function dispatchNativeRoute(
  request: Request,
  database: WorkerDatabaseClient,
  env: BackendEnv,
  matches: NativeRouteMatches,
): Promise<Response> {
  const {
    cmsAdminFormSubmissionsExportMatch,
    cmsAdminFormSubmissionsMatch,
    cmsAdminBlogExportMatch,
    cmsAdminBlogBulkMatch,
    cmsAdminBlogMatch,
    cmsAdminBlogDetailMatch,
    cmsAdminCategoryMatch,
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
    cmsAdminMediaListMatch,
    cmsAdminAnnouncementMatch,
    cmsAdminNavigationMatch,
    cmsAdminNavigationPublishMatch,
    cmsAdminPageMutationsMatch,
    cmsAdminPageDetailMatch,
    cmsAdminPageListMatch,
    cmsAdminCreateMatch,
    cmsAdminUpdateMatch,
    pancakeStorefrontProductMatch,
    cartMatch,
    inventoryMatch,
    cartLineMatch,
    cartAddMatch,
    cartCreateMatch,
    cartUpdateMatch,
    customerOrdersMatch,
    customerReceiptMatch,
    customerOrderDetailMatch,
    customerMarketingPreferencesMatch,
    customerOrderPreferencesMatch,
    customerProfileMatch,
    sitemapXmlMatch,
    sitemapMatch,
    categoriesMatch,
    categoryMatch,
    blogListMatch,
    blogPostMatch,
    storefrontMetadataMatch,
    storefrontHomeMatch,
    storefrontChromeMatch,
    announcementMatch,
    navigationMatch,
    experimentsMatch,
    cmsPageMatch,
    courierTelemetryMatch,
  } = matches;

  if (courierTelemetryMatch)
    return handleCourierTelemetryRequest(request, database, env);

  if (cmsAdminFormSubmissionsExportMatch)
    return handleCmsAdminFormSubmissionsExportRequest(request, database, env);
  if (cmsAdminFormSubmissionsMatch)
    return handleCmsAdminFormSubmissionsRequest(
      request,
      database,
      env,
      typeof cmsAdminFormSubmissionsMatch === "object"
        ? decode(cmsAdminFormSubmissionsMatch[1])
        : undefined,
    );
  if (cmsAdminBlogExportMatch) return handleCmsAdminBlogExportRequest(request, database, env);
  if (cmsAdminBlogBulkMatch) return handleCmsAdminBlogBulkRequest(request, database, env);
  if (cmsAdminBlogMatch) return handleCmsAdminBlogRequest(request, database, env);
  if (cmsAdminBlogDetailMatch)
    return handleCmsAdminBlogRequest(request, database, env, decode(cmsAdminBlogDetailMatch[1]));
  if (cmsAdminCategoryMatch) return handleCmsAdminCategoryRequest(request, database, env);
  if (cmsAdminBlockPresetsMatch) return handleAdminBlockPresetsRequest(request, database, env);
  if (cmsAdminBlockPresetDetailMatch)
    return handleAdminBlockPresetsRequest(request, database, env, decode(cmsAdminBlockPresetDetailMatch[1]));
  if (cmsAdminFormSettingsMatch) return handleAdminCmsFormSettingsRequest(request, database, env);
  if (cmsAdminExperimentsMatch || cmsAdminExperimentCreateMatch)
    return handleAdminCmsExperimentsRequest(request, database, env);
  if (cmsAdminExperimentDetailMatch)
    return handleAdminCmsExperimentsRequest(request, database, env, decode(cmsAdminExperimentDetailMatch[1]));
  if (cmsAdminComponentsMatch) return handleAdminCmsComponentsRequest(request, database, env);
  if (cmsAdminComponentDetailMatch)
    return handleAdminCmsComponentsRequest(request, database, env, decode(cmsAdminComponentDetailMatch[1]));
  if (
    cmsAdminRedirectsMatch ||
    cmsAdminRedirectDetailMatch ||
    cmsAdminRedirectBulkMatch ||
    cmsAdminRedirectExportMatch ||
    cmsAdminRedirectImportMatch ||
    cmsAdminRedirectResolveMatch
  )
    return handleAdminCmsRedirectsRequest(request, database, env);
  if (adminStorefrontHomeMatch) return handleAdminStorefrontHomeRequest(request, database, env);
  if (adminWorkflowEntitiesMatch) return handleAdminWorkflowEntitiesRequest(request, database, env);
  if (cmsAdminMediaListMatch) return handleCmsAdminMediaListRequest(request, database, env);
  if (cmsAdminAnnouncementMatch) return handleCmsAdminAnnouncementRequest(request, database, env);
  if (cmsAdminNavigationMatch) return handleCmsAdminNavigationRequest(request, database, env);
  if (cmsAdminNavigationPublishMatch) return handleCmsAdminNavigationRequest(request, database, env, true);
  if (cmsAdminPageMutationsMatch)
    return handleCmsAdminPageMutationsRequest(request, database, env, decode(cmsAdminPageMutationsMatch[1]));
  if (cmsAdminPageDetailMatch)
    return handleCmsAdminPageRequest(request, database, env, decode(cmsAdminPageDetailMatch[1]));
  if (cmsAdminPageListMatch || cmsAdminCreateMatch) return handleCmsAdminPageRequest(request, database, env);
  if (cmsAdminUpdateMatch)
    return handleCmsAdminPageRequest(request, database, env, decode(cmsAdminUpdateMatch[1]));
  if (pancakeStorefrontProductMatch)
    return handlePancakeStorefrontProductRequest(request, database, env, decode(pancakeStorefrontProductMatch[1]));
  if (cartMatch) return handleCartRequest(request, database, decode(cartMatch[1]));
  if (inventoryMatch)
    return handleInventoryAvailabilityRequest(request, database, decode(inventoryMatch[1]), {
      organizationId: env.DEFAULT_ORGANIZATION_ID ?? env.CMS_ORGANIZATION_ID,
      shopId: env.PANCAKE_SHOP_ID,
    });
  if (cartLineMatch)
    return handleCartLineQuantityRequest(request, database, decode(cartLineMatch[1]), decode(cartLineMatch[2]));
  if (cartAddMatch) return handleAddCartLineRequest(request, database, decode(cartAddMatch[1]));
  if (cartCreateMatch) return handleCreateCartRequest(request, database);
  if (cartUpdateMatch) return handleCartUpdateRequest(request, database, decode(cartUpdateMatch[1]));
  if (customerOrdersMatch)
    return isLocalSimulatedCommerce(env)
      ? handleSimulatedCustomerOrdersRequest(request, env)
      : handleCustomerOrdersRequest(request, database, env);
  if (customerReceiptMatch)
    return handleCustomerReceiptRequest(request, database, env, decode(customerReceiptMatch[1]));
  if (customerOrderDetailMatch)
    return isLocalSimulatedCommerce(env)
      ? handleSimulatedCustomerOrderDetailRequest(request, env, customerOrderDetailMatch[1])
      : handleCustomerOrderDetailRequest(request, database, env, decode(customerOrderDetailMatch[1]));
  if (customerMarketingPreferencesMatch)
    return handleCustomerMarketingPreferencesRequest(request, database, env);
  if (customerOrderPreferencesMatch)
    return handleCustomerOrderPreferencesRequest(request, database, env);
  if (customerProfileMatch) return handleCustomerProfileRequest(request, database, env);
  if (sitemapXmlMatch)
    return handleSitemapXmlRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID, env.PUBLIC_SITE_URL);
  if (sitemapMatch)
    return handleSitemapRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (categoriesMatch)
    return handleCategoryRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (categoryMatch)
    return handleCategoryRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID, decode(categoryMatch[1]));
  if (blogListMatch)
    return handleBlogRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (blogPostMatch)
    return handleBlogRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID, decode(blogPostMatch[1]));
  if (storefrontMetadataMatch) return handleStorefrontMetadataRequest(request, database);
  if (storefrontChromeMatch)
    return handleStorefrontChromeRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (storefrontHomeMatch)
    return handleStorefrontHomeRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (announcementMatch)
    return handleAnnouncementRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (navigationMatch)
    return handleNavigationRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (experimentsMatch)
    return handleCmsExperimentsPublicRequest(request, database, env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  if (cmsPageMatch)
    return handleCmsPageRequest(request, database, decode(cmsPageMatch[1]), env.CMS_ORGANIZATION_ID ?? env.DEFAULT_ORGANIZATION_ID);
  return Promise.resolve(new Response("Not Found", { status: 404 }));
}
