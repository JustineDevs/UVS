import { matchCmsAdminRoutes } from "./cms-admin-route-matches.ts";

/**
 * Pure route recognition for the Worker dispatcher.
 * Keep database access, auth, and response construction outside this module.
 */
export function matchBackendRoutes(request: Request) {
  const path = new URL(request.url).pathname;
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
    const courierTelemetryMatch =
      request.method === "POST" &&
      path === "/api/integrations/couriers/telemetry";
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
      ["GET", "POST"].includes(request.method) &&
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
    const {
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
    } = matchCmsAdminRoutes(request, path);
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
    const storefrontChromeMatch =
      request.method === "GET" && path === "/store/chrome";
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
  return {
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
  };
}
