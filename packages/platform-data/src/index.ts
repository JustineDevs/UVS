/**
 * @universal-music-store/platform-data
 *
 * Supabase-backed platform data: identity, RBAC, compliance.
 * Per ADR-0002: Webcake owns commerce; Supabase owns identity, compliance, archive.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function createSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url) throw new Error("Missing SUPABASE_URL");

  if (process.env.NODE_ENV === "production") {
    if (!secretKey) {
      throw new Error(
        "SUPABASE_SECRET_KEY is required in production (publishable key bypass is disabled)",
      );
    }
    return createClient(url, secretKey);
  }

  if (!secretKey && !publishableKey) {
    throw new Error("Missing Supabase credentials (set SUPABASE_SECRET_KEY or SUPABASE_PUBLISHABLE_KEY)");
  }
  if (!secretKey) {
    console.warn("[platform-data] SUPABASE_SECRET_KEY not set; falling back to publishable key (dev only)");
  }
  return createClient(url, secretKey ?? publishableKey!);
}

/**
 * Returns null when Supabase env is missing or invalid (instead of throwing).
 * Use in API routes to return 503 instead of 500.
 */
export function tryCreateSupabaseClient(): SupabaseClient | null {
  try {
    return createSupabaseClient();
  } catch (e) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[platform-data] tryCreateSupabaseClient:", e);
    }
    return null;
  }
}

export { isMissingTableOrSchemaError } from "./supabase-errors.js";
export { assertPaymentCheckoutTransition, isPaymentCheckoutState } from "./payment-state-machine.js";
export {
  defaultPlatformRuntimeSettings,
  getPlatformRuntimeSettings,
  mergePlatformRuntimeSettings,
  upsertPlatformRuntimeSettings,
  type PlatformRuntimeSettings,
} from "./runtime-settings.js";
export {
  archiveCmsComponentDefinition,
  getCmsComponentDefinitionForOrganization,
  listCmsComponentDefinitionsForOrganization,
  mergeCmsComponentDefinitions,
  publishCmsComponentDefinition,
  saveCmsComponentDefinition,
  type CmsComponentDefinitionRow,
} from "./cms-components.js";
/** Publishable client for public reads (e.g. storefront home CMS). */
export function createSupabasePublishableClient() {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url?.trim() || !publishableKey?.trim()) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY");
  }
  return createClient(url.trim(), publishableKey.trim());
}

export {
  upsertOAuthUser,
  isStaffRole,
  checkStaffRole,
  type StaffCheckSession,
} from "./admin-users.js";
export {
  STAFF_PERMISSION_KEYS,
  isStaffRbacStrictEnv,
  staffHasPermission,
  staffPermissionListForSession,
  staffSessionAllows,
  resolveStaffPermissionsForUserId,
  type StaffPermissionKey,
  type StaffSessionLike,
} from "./permissions.js";
export {
  authorizeResourceContext,
  normalizeResourceContext,
  resourceContextAllows,
  type ResourceContext,
  type ResourceContextGrant,
} from "./resource-context.js";
export { reportDateKey, toUtcStorageTimestamp, utcDateRange } from "./utc-time.js";
export {
  exportDataSubjectByEmail,
  deleteDataSubjectByEmail,
  purgeExpiredPrivacyData,
  anonymizeStaleOrderAddresses,
  type DataSubjectExport,
} from "./compliance.js";
export {
  PRIVACY_DATA_INVENTORY,
  canSendMarketingEmail,
  privacyAsset,
  retentionCutoff,
  type PrivacyDataAction,
  type PrivacyDataAsset,
} from "./privacy-inventory.js";

export {
  listEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  type Employee,
  type EmployeeRole,
  type CreateEmployeeInput,
  type UpdateEmployeeInput,
} from "./employees.js";

export {
  hashPin,
  verifyPinHash,
  setEmployeePin,
  verifyEmployeePin,
  requirePinApproval,
} from "./employee-pins.js";

export {
  listReasonRegistry,
  upsertReasonRegistry,
  deleteReasonRegistry,
  type ReasonRegistryRow,
  type ReasonRegistryKind,
} from "./reason-registry.js";

export { assertRefundTransition, recordRefundLifecycle, type RefundLifecycleRow, type RefundLifecycleStatus } from "./refund-lifecycle.js";
export {
  activityMetrics,
  crmDeduplicationKey,
  forecastPipeline,
  normalizeCrmEmail,
  routeLead,
  scoreLead,
  type CrmActivity,
  type LeadProfile,
} from "./crm-operations.js";

export {
  listCampaigns,
  createCampaign,
  updateCampaign,
  executeCampaign,
  recordCampaignMessage,
  type Campaign,
  type CampaignType,
} from "./campaigns.js";

export {
  computeClv,
  computeRetention,
  computeSalesTrends,
  type ClvResult,
  type RetentionMetric,
  type SalesTrend,
} from "./analytics.js";

export {
  mergeStorefrontHomePayload,
  getStorefrontHomeContent,
  upsertStorefrontHomeContent,
  loadStorefrontHomeContentForPublic,
  DEFAULT_STOREFRONT_HOME_PAYLOAD,
  type StorefrontHomeSectionLayout,
  type StorefrontHomePayload,
  type StorefrontHomeTile,
} from "./storefront-home-cms.js";

export {
  createProductReview,
  deleteProductReview,
  getProductReviewById,
  listProductReviews,
  updateProductReview,
  type CreateProductReviewInput,
  type ListProductReviewsOptions,
  type ProductReviewRow,
  type ProductReviewStatus,
  type UpdateProductReviewInput,
} from "./product-reviews.js";

export {
  inferReviewProofMedia,
  type ReviewProofMedia,
  type ReviewProofMediaKind,
} from "./review-proof-media.js";

export {
  EMPTY_STOREFRONT_PUBLIC_METADATA,
  mergeStorefrontPublicMetadataPayload,
  getStorefrontPublicMetadata,
  upsertStorefrontPublicMetadata,
  resolveStorefrontPublicMetadataWithEnv,
  storefrontSocialLinks,
  loadStorefrontPublicMetadataForPublic,
  loadStorefrontPublicMetadataResolvedForPublic,
  type StorefrontPublicMetadataPayload,
  type StorefrontSocialLink,
} from "./storefront-public-metadata.js";

export { isCmsPubliclyVisible } from "./cms-public-visibility.js";

export type {
  CmsPageType,
  CmsPublishStatus,
  CmsNavLink,
  CmsNavFeatured,
  CmsFooterColumn,
  CmsSocialLink,
  CmsNavigationPayload,
  CmsComponentPropType,
  CmsComponentPropOption,
  CmsComponentPropDefinition,
  CmsComponentMatch,
  CmsComponentSlotDefinition,
  CmsComponentVariant,
  CmsComponentDefinition,
  CmsBlockDefinition,
  CmsDataRequirement,
  CmsResponsivePolicy,
  CmsAccessibilityPolicy,
  CmsMigrationDefinition,
  CmsComponentInstance,
  CmsBlock,
  CmsNode,
  CmsMutationRecord,
  CmsPageRow,
  CmsPageBlockPresetRow,
  CmsBlogPostRow,
} from "./cms-types.js";

export {
  CMS_COMPONENT_DEFINITIONS,
  canonicalCmsBlockDefinition,
  listCmsBlockDefinitions,
  getCmsBlockDefinition,
  validateCmsBlockInstance,
  isSafeCmsStyleKey,
  listCmsComponentDefinitions,
  listCmsBlockPalette,
  getCmsComponentDefinition,
  cmsComponentIdForType,
  cmsBlockTypeForComponentId,
  getCmsDefaultProps,
  getCmsVariant,
  resolveCmsComponentDefinition,
  resolveCmsInstanceProps,
  componentInstanceFromBlock,
  blockFromComponentInstance,
} from "./cms-component-registry.js";

export {
  cmsBlocksToTree,
  cmsTreeToBlocks,
  normalizeCmsTree,
  validateCmsPublishTree,
  listCmsPages,
  getCmsPageById,
  getCmsPageBySlugLocalePublic,
  listCmsPagesForSitemapPublic,
  getCmsPageBySlugAdmin,
  upsertCmsPage,
  appendCmsPageMutations,
  listCmsPageMutations,
  deleteCmsPage,
  listCmsPageVersions,
  getCmsPageBySlugPreview,
  getCmsPageAncestorTrail,
  getCmsPageBreadcrumbTrail,
  type UpsertCmsPageInput,
} from "./cms-pages.js";

export {
  getCmsNavigationPayload,
  getCmsNavigationPayloadAdmin,
  upsertCmsNavigationPayload,
  normalizeNavigationPayloadInput,
  getCmsNavigationDraftPayload,
  mergeNavigationDraftOverLive,
  upsertCmsNavigationDraftPayload,
  publishCmsNavigationDraft,
  parseNavLink,
  type CmsNavigationDraftPayload,
} from "./cms-navigation.js";

export {
  listCmsPageBlockPresets,
  insertCmsPageBlockPreset,
  deleteCmsPageBlockPreset,
} from "./cms-page-block-presets.js";

export {
  CMS_ANNOUNCEMENT_DEFAULT_ID,
  getCmsAnnouncement,
  listCmsAnnouncementsAdmin,
  listCmsAnnouncementsForLocalePublic,
  resolveAnnouncementStack,
  upsertCmsAnnouncement,
  deleteCmsAnnouncement,
  getCmsAnnouncementAnalyticsMap,
  incrementCmsAnnouncementMetric,
  type CmsAnnouncementRow,
  type CmsAnnouncementAnalyticsRow,
  type UpsertCmsAnnouncementInput,
} from "./cms-announcement.js";

export {
  listCmsCategoryContent,
  upsertCmsCategoryContent,
  getCmsCategoryContentPublic,
  type CmsCategoryContentRow,
} from "./cms-category.js";

export {
  CMS_MEDIA_TAG_CATALOG_PRODUCT,
  applyCmsMediaUrls,
  cmsMediaRowIsCatalogProduct,
  ensureExternalCatalogProductMediaRows,
  findCmsMediaCatalogProductByPublicUrl,
  findCmsMediaReferences,
  getCmsMediaById,
  insertCmsMedia,
  listCmsMedia,
  mediaIdPropKey,
  mediaUrlPropKey,
  normalizeCatalogMediaUrlForDb,
  resolveCmsMediaUrls,
  softDeleteCmsMedia,
  stripResolvedCmsMediaUrls,
  updateCmsMedia,
  type CmsMediaRow,
  type ListCmsMediaOptions,
  type CmsMediaReferenceHit,
} from "./cms-media.js";

export {
  listCmsBlogPosts,
  getCmsBlogPostById,
  getCmsBlogPostBySlugAdmin,
  upsertCmsBlogPost,
  deleteCmsBlogPost,
  getCmsBlogPostBySlugPublic,
  listCmsBlogPostsPublic,
  listCmsBlogPostsForSitemapPublic,
  getCmsBlogPostBySlugPreview,
  type UpsertCmsBlogInput,
} from "./cms-blog.js";

export {
  listCmsFormSubmissions,
  insertCmsFormSubmission,
  updateCmsFormSubmission,
  getCmsFormSettings,
  upsertCmsFormSettings,
  CMS_FORM_KEYS,
  type CmsFormKey,
  type CmsFormSubmissionRow,
  type CmsFormSettingsRow,
  type ListCmsFormSubmissionsOptions,
} from "./cms-forms.js";

export {
  listCmsRedirects,
  upsertCmsRedirect,
  deleteCmsRedirect,
  getCmsRedirectForPath,
  type CmsRedirectRow,
} from "./cms-redirects.js";

export {
  listCmsAbExperiments,
  upsertCmsAbExperiment,
  incrementCmsAbExperimentImpressions,
  type CmsAbExperimentRow,
} from "./cms-experiments.js";

export {
  loadCmsPagePublic,
  loadCmsPagePreviewPublic,
  loadCmsNavigationPublic,
  loadCmsAnnouncementsPublic,
  loadCmsAnnouncementPublic,
  loadCmsCategoryContentPublic,
  loadCmsCategoryContentListPublic,
  loadCmsBlogListPublic,
  loadCmsBlogPostPublic,
  loadCmsAbExperimentsActivePublic,
  loadCmsStorefrontChromePublic,
  loadCmsSitemapEntries,
} from "./cms-storefront.js";

export {
  findOpenPaymentAttemptForCart,
  registerPaymentAttempt,
  getPaymentAttemptByCorrelationId,
  findPaymentAttemptByWebcakeOrderId,
  updatePaymentAttemptByCorrelationId,
  mergePaymentAttemptProviderPayload,
  mergePaymentAttemptPayloadByWebcakeOrderId,
  incrementFinalizeAttempts,
  claimPaymentAttemptForFinalization,
  listOpenPaymentAttempts,
  listStuckPaymentAttempts,
  listStalePaymentAttempts,
  listRecentPaymentAttempts,
  countPaymentAttemptsByStatuses,
  computeNextQuoteVersionForFingerprintPatch,
  fetchPaymentAttemptInvalidationDayBuckets,
  paymentAttemptMatchesCatalogMutation,
  shouldReusePaymentAttempt,
  type PaymentAttemptRow,
  type RegisterPaymentAttemptInput,
  COD_PAYMENT_PROVIDER,
} from "./payment-ledger.js";

export { PAYMENT_OUTBOX_EVENT_TYPES } from "./payment-outbox-events.js";

export {
  PAYMENT_METHODS,
  PAYMENT_STATES,
  assessCodEligibility,
  assertPaymentStateTransition,
  createCodPaymentAdapter,
  createGatewayPaymentAdapter,
  createPaymentService,
  ledgerPostingForPayment,
  type CodEligibilityInput,
  type GatewayTransport,
  type PaymentAdapter,
  type PaymentInitiationInput,
  type PaymentIntent,
  type PaymentMethod,
  type PaymentState,
  type LedgerAccount,
  type PaymentLedgerPosting,
} from "./payment-service.js";

export {
  isAuthorizingPaymentStale,
  paymentStateFromGatewayEvent,
  reconcileGatewaySettlement,
  reconcileGatewaySettlementBatch,
  type GatewaySettlementRow,
  type GatewaySettlementProvider,
  type GatewayWebhookEvent,
  type PaymentReconciliationDifference,
  type PaymentReconciliationResult,
} from "./payment-reconciliation.js";

export {
  enqueueJob,
  completeJob,
  failJob,
  claimNextRunnableJob,
  releaseJobFailure,
  type BackgroundJob,
  type JobStatus,
} from "./background-jobs.js";

export {
  campaignScheduleMatches,
  enqueueDueCampaignJobs,
} from "./campaign-schedule.js";

export {
  enqueueOutboxEvent,
  listPendingOutboxEvents,
  processOutboxBatch,
  failOutboxEventWithBackoff,
  type OutboxEvent,
} from "./outbox.js";
