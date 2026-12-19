import { z } from "zod";
import { storefrontCustomerProfilePatchSchema } from "@universal-music-store/validation";
import {
  cartMergePostBodySchema,
  cmsBlockSchema,
  cmsFormSubmissionPayloadSchema,
  storefrontReviewPostBodySchema,
} from "@universal-music-store/validation";
import {
  cmsAnnouncementSchema,
  cmsBlogBulkSchema,
  cmsBlogSchema,
  cmsExperimentSchema,
  cmsFormSettingsSchema,
  cmsFormSubmissionSchema,
  cmsNavigationSchema,
  cmsPageSchema,
  cmsPresetSchema,
  cmsRedirectBulkSchema,
  cmsRedirectSchema,
} from "./cms-route-contracts";
import {
  cmsComponentActionSchema,
  cmsComponentWriteSchema,
} from "./cms-component-contract";
import {
  e2eAuthRequestSchema,
  e2eAuthResponseSchema,
} from "./e2e-auth-contract";

export const adminCampaignCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    type: z.enum(["winback", "birthday", "first_purchase", "upsell", "custom"]),
    segment_id: z.string().uuid().nullable().optional(),
    subject: z.string().trim().max(240).nullable().optional(),
    body_template: z.string().max(100_000).nullable().optional(),
    schedule_cron: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

export const adminEmployeePinSchema = z
  .object({ pin: z.string().regex(/^\d{4,8}$/) })
  .strict();
export const adminWorkflowTransitionSchema = z
  .object({
    entity_type: z.enum([
      "catalog_product",
      "sales_order",
      "inventory_adjustment",
      "campaign",
      "cms_page",
      "chat_order",
    ]),
    entity_id: z.string().trim().min(1).max(200),
    to_state: z.string().trim().min(1).max(40),
    notes: z.string().trim().max(2000).nullable().optional(),
    expected_updated_at: z.string().datetime().optional(),
  })
  .strict();

export const accountMarketingPreferencesPatchSchema = z
  .object({
    subscribed: z.boolean(),
    channel: z
      .enum([
        "email",
        "order_updates",
        "back_in_stock",
        "promotions",
        "wallet",
        "platform_updates",
      ])
      .default("email"),
  })
  .strict();

export const accountOrderPreferencesPatchSchema = z
  .object({
    outOfStockAction: z.enum(["remove_and_continue", "cancel_order", "ask_me"]),
  })
  .strict();

const pancakeOrderRequestSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            variantId: z.string().trim().min(1),
            quantity: z.number().int().positive(),
          })
          .passthrough(),
      )
      .min(1)
      .max(50),
    paymentMethod: z.enum(["cod", "gateway"]).optional(),
    shippingAddress: z.record(z.string(), z.unknown()).optional(),
    shippingMethodId: z.literal("nationwide").optional(),
    note: z.string().max(2_000).optional(),
  })
  .passthrough();

const pancakeOrderResponseSchema = z.record(z.string(), z.unknown());

const cmsPreviewSessionRequestSchema = z
  .object({
    bootstrap: z.string().trim().max(512).optional(),
    slug: z.string().trim().max(300).optional(),
    locale: z.string().trim().max(20).optional(),
    token: z.string().trim().max(512).optional(),
    kind: z.enum(["page", "blog"]).optional(),
  })
  .strict();

const cmsPreviewSessionResponseSchema = z
  .object({
    ok: z.boolean().optional(),
    slug: z.string().optional(),
    locale: z.string().optional(),
    expiresIn: z.number().int().positive().optional(),
    bootstrap: z.string().optional(),
    error: z.string().optional(),
  })
  .passthrough();


const adminEmployeeFields = {
  full_name: z.string().trim().min(1).max(200),
  email: z.string().trim().toLowerCase().email().max(320).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(["admin", "manager", "cashier", "staff"]).optional(),
  hired_at: z.string().datetime().optional(),
  user_id: z.string().trim().max(200).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
};
export const adminEmployeeCreateSchema = z.object(adminEmployeeFields).strict();
export const adminEmployeePatchSchema = z
  .object({
    ...adminEmployeeFields,
    is_active: z.boolean().optional(),
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one employee field is required",
  });

export const storefrontPrivacyErasureConfirmationSchema = z
  .object({
    confirmation: z.literal("DELETE"),
  })
  .strict();
export const cmsAnnouncementTrackSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    locale: z.string().trim().min(2).max(16).default("en"),
    metric: z.enum(["impression", "click", "dismiss"]),
  })
  .strict();
export const cmsExperimentImpressionSchema = z
  .object({
    experiment_key: z.string().trim().min(1).max(120),
    variant_id: z.string().trim().min(1).max(120),
  })
  .strict();
export const storefrontReviewRouteSchema =
  storefrontReviewPostBodySchema.extend({
    recaptchaToken: z.string().trim().min(1).max(4096).optional(),
  });
const optionalBoundedText = (max: number) =>
  z.string().trim().max(max).optional();
const optionalSafeLink = z.string().trim().max(2_048).optional();

export const adminProfilePatchSchema = z
  .object({
    name: optionalBoundedText(200),
  })
  .strict();

export const adminRuntimeSettingsSchema = z
  .object({
    maintenanceMode: z.boolean().optional(),
    storeName: optionalBoundedText(320),
    supportEmail: optionalBoundedText(320),
    supportPhone: optionalBoundedText(320),
    cmsLocale: optionalBoundedText(16),
    merchantCountry: optionalBoundedText(3),
    featureFlags: z
      .object({
        reviews: z.boolean().optional(),
        experiments: z.boolean().optional(),
      })
      .strict()
      .optional(),
    retentionDays: z.number().int().min(1).max(3_650).optional(),
    lowStockThreshold: z.number().int().min(0).max(10_000_000).optional(),
    rateLimits: z
      .object({
        checkoutIntentPerMinute: z.number().int().min(1).max(10_000).optional(),
        checkoutBurstPerMinute: z.number().int().min(1).max(10_000).optional(),
        checkoutMaxPer15Minutes: z
          .number()
          .int()
          .min(1)
          .max(100_000)
          .optional(),
      })
      .strict()
      .optional(),
    pickup: z
      .object({
        name: optionalBoundedText(320),
        phone: optionalBoundedText(320),
        province: optionalBoundedText(320),
        city: optionalBoundedText(320),
        area: optionalBoundedText(320),
        address: optionalBoundedText(1_000),
      })
      .strict()
      .optional(),
    policyLinks: z
      .object({
        shipping: optionalSafeLink,
        returns: optionalSafeLink,
        terms: optionalSafeLink,
        privacy: optionalSafeLink,
        cookies: optionalSafeLink,
        accessibility: optionalSafeLink,
        warrantyPdf: optionalSafeLink,
      })
      .strict()
      .optional(),
  })
  .strict();

export const adminStorefrontPublicMetadataSchema = z
  .object({
    storeName: optionalBoundedText(320),
    instagramUrl: optionalSafeLink,
    facebookUrl: optionalSafeLink,
    tiktokUrl: optionalSafeLink,
    youtubeUrl: optionalSafeLink,
    xUrl: optionalSafeLink,
    linkedinUrl: optionalSafeLink,
    whatsappUrl: optionalSafeLink,
    messengerUrl: optionalSafeLink,
    supportEmail: optionalBoundedText(320),
    supportPhone: optionalBoundedText(320),
    shippingPolicyUrl: optionalSafeLink,
    returnsPolicyUrl: optionalSafeLink,
    termsUrl: optionalSafeLink,
    privacyUrl: optionalSafeLink,
    cookiesUrl: optionalSafeLink,
    accessibilityUrl: optionalSafeLink,
    warrantyPdfUrl: optionalSafeLink,
  })
  .strict();

const homeLayoutSchema = z
  .object({
    maxWidth: optionalBoundedText(40),
    minHeight: optionalBoundedText(40),
    paddingBlock: optionalBoundedText(40),
    paddingInline: optionalBoundedText(40),
  })
  .strict();
const homeStyleSchema = z
  .object({
    headlineFont: z.enum(["headline", "body", "mono"]).optional(),
    textTone: z.enum(["brand", "neutral", "muted"]).optional(),
    headlineSize: z.enum(["compact", "default", "hero"]).optional(),
    contentWidth: z.enum(["standard", "wide", "extra"]).optional(),
  })
  .strict();
export const adminStorefrontHomeSchema = z
  .object({
    visualBlocks: z.array(cmsBlockSchema).max(200).optional(),
    domOverrides: z
      .record(
        z.string().trim().min(1).max(128),
        z.record(z.string().trim().min(1).max(128), z.string().max(500)),
      )
      .superRefine((value, ctx) => {
        if (Object.keys(value).length > 200)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "At most 200 DOM override entries allowed",
          });
      })
      .optional(),
    sectionLayout: z
      .object({
        hero: homeLayoutSchema.optional(),
        tiles: homeLayoutSchema.optional(),
        latest: homeLayoutSchema.optional(),
        newsletter: homeLayoutSchema.optional(),
      })
      .strict()
      .optional(),
    hero: z
      .object({
        line1: optionalBoundedText(320),
        line2: optionalBoundedText(320),
        lead: optionalBoundedText(2_000),
        showPrivacyLink: z.boolean().optional(),
        ctaLabel: optionalBoundedText(200),
        ctaHref: optionalSafeLink,
        imageUrl: optionalSafeLink,
        mediaType: z.enum(["image", "video"]).optional(),
        videoUrl: optionalSafeLink,
        layout: homeLayoutSchema.optional(),
        style: homeStyleSchema.optional(),
      })
      .strict()
      .optional(),
    tiles: z
      .array(
        z
          .object({
            href: optionalSafeLink,
            title: optionalBoundedText(320),
            linkLabel: optionalBoundedText(200),
            subtitle: optionalBoundedText(500),
            imageUrl: optionalSafeLink,
            variant: z.enum(["large", "small", "wide"]).optional(),
          })
          .strict(),
      )
      .max(100)
      .optional(),
    latestSection: z
      .object({
        title: optionalBoundedText(320),
        viewAllLabel: optionalBoundedText(200),
        viewAllHref: optionalSafeLink,
      })
      .strict()
      .optional(),
    newsletter: z
      .object({
        title: optionalBoundedText(320),
        body: optionalBoundedText(2_000),
        placeholder: optionalBoundedText(320),
        buttonLabel: optionalBoundedText(200),
      })
      .strict()
      .optional(),
  })
  .strict();
export const adminStorefrontHomeResponseSchema = z
  .object({
    data: adminStorefrontHomeSchema,
    devMode: z.boolean().optional(),
  })
  .strict();

export const internalCommerceInvalidationSchema = z
  .object({
    scope: z.enum(["commerce", "cms"]).optional(),
    classification: z
      .enum([
        "editorial_only",
        "merchandising_only",
        "sellability_affecting",
        "checkout_affecting",
      ])
      .optional(),
    productHandles: z
      .array(z.string().trim().min(1).max(220))
      .max(200)
      .optional(),
    productIds: z.array(z.string().trim().min(1).max(200)).max(200).optional(),
    variantIds: z.array(z.string().trim().min(1).max(200)).max(200).optional(),
    collectionHandles: z
      .array(z.string().trim().min(1).max(220))
      .max(200)
      .optional(),
    actorEmail: z.string().trim().email().max(320).nullable().optional(),
    reason: optionalBoundedText(1_000),
  })
  .strict();
export const adminProfileResponseSchema = z
  .object({
    ok: z.literal(true),
    name: z.string().nullable(),
  })
  .strict();
const storefrontPublicMetadataDataSchema = z
  .object({
    storeName: z.string(),
    instagramUrl: z.string(),
    facebookUrl: z.string(),
    tiktokUrl: z.string(),
    youtubeUrl: z.string(),
    xUrl: z.string(),
    linkedinUrl: z.string(),
    whatsappUrl: z.string(),
    messengerUrl: z.string(),
    supportEmail: z.string(),
    supportPhone: z.string(),
    shippingPolicyUrl: z.string(),
    returnsPolicyUrl: z.string(),
    termsUrl: z.string(),
    privacyUrl: z.string(),
    cookiesUrl: z.string(),
    accessibilityUrl: z.string(),
    warrantyPdfUrl: z.string(),
  })
  .strict();
export const adminStorefrontPublicMetadataResponseSchema = z
  .object({ data: storefrontPublicMetadataDataSchema })
  .strict();
const runtimeSettingsDataSchema = z
  .object({
    maintenanceMode: z.boolean(),
    storeName: z.string(),
    supportEmail: z.string(),
    supportPhone: z.string(),
    cmsLocale: z.string(),
    merchantCountry: z.string(),
    featureFlags: z
      .object({ reviews: z.boolean(), experiments: z.boolean() })
      .strict(),
    retentionDays: z.number().int(),
    lowStockThreshold: z.number().int(),
    rateLimits: z
      .object({
        checkoutIntentPerMinute: z.number().int(),
        checkoutBurstPerMinute: z.number().int(),
        checkoutMaxPer15Minutes: z.number().int(),
      })
      .strict(),
    pickup: z
      .object({
        name: z.string(),
        phone: z.string(),
        province: z.string(),
        city: z.string(),
        area: z.string(),
        address: z.string(),
      })
      .strict(),
    policyLinks: z
      .object({
        shipping: z.string(),
        returns: z.string(),
        terms: z.string(),
        privacy: z.string(),
        cookies: z.string(),
        accessibility: z.string(),
        warrantyPdf: z.string(),
      })
      .strict(),
  })
  .strict();
export const adminRuntimeSettingsResponseSchema = z
  .object({ data: runtimeSettingsDataSchema })
  .strict();

const integrationHealthEntrySchema = z
  .object({
    provider: z.string(),
    status: z.enum(["healthy", "degraded", "down", "unconfigured"]),
    sdkVersion: z.string().nullable(),
    lastWebhookAt: z.string().datetime().nullable(),
    webhookStatus: z.enum(["unknown", "healthy", "failing"]),
    envPresent: z.boolean(),
    note: z.string(),
  })
  .strict();
export const adminIntegrationHealthResponseSchema = z
  .object({ entries: z.array(integrationHealthEntrySchema) })
  .strict();

const adminRoleSummarySchema = z
  .object({
    role: z.string(),
    group: z.string(),
    accessLevel: z.string(),
    users: z.number().int().nonnegative(),
    permissionSets: z.array(z.string()),
    lastReview: z.string(),
    owner: z.string(),
    status: z.literal("Active"),
  })
  .strict();
export const adminRolesResponseSchema = z
  .object({ data: z.array(adminRoleSummarySchema) })
  .strict();

const unifiedSessionSchema = z
  .object({
    user: z
      .object({
        id: z.string().optional(),
        email: z.string().email().optional(),
        name: z.string().nullable().optional(),
        image: z.string().nullable().optional(),
        role: z.string().optional(),
        permissions: z.array(z.string()).optional(),
      })
      .strict(),
    expires: z.string().datetime(),
    authenticatedAt: z.number().finite().optional(),
  })
  .strict();
export const authSessionResponseSchema = unifiedSessionSchema.nullable();
export const healthResponseSchema = z
  .object({
    service: z.literal("storefront"),
    status: z.literal("ok"),
    timestamp: z.string().datetime(),
  })
  .strict();
export const healthSopResponseSchema = z
  .object({
    status: z.enum(["ok", "degraded"]),
    commerceSource: z.literal("cloudflare_worker"),
    worker: z
      .object({ configured: z.boolean(), readyReachable: z.boolean() })
      .strict(),
    deployment: z.object({ commitSha: z.string().min(1).max(200) }).strict(),
    timestamp: z.string().datetime(),
  })
  .strict();
export const searchSuggestionsResponseSchema = z
  .object({
    suggestions: z
      .array(
        z
          .object({
            slug: z.string().min(1).max(300),
            name: z.string().min(1).max(300),
            minPrice: z.number().finite().nonnegative(),
            imageUrl: z.string().url().max(2_000).optional(),
          })
          .strict(),
      )
      .max(8),
    error: z.string().max(100).optional(),
    retryAfter: z.number().int().nonnegative().max(86_400).optional(),
  })
  .strict();
export const catalogDefaultVariantResponseSchema = z
  .object({
    variantId: z.string().min(1).max(300),
    sku: z.string().max(300),
    price: z.number().finite().nonnegative().nullable(),
    currency: z.string().length(3),
    productName: z.string().max(500).optional(),
    imageUrl: z.string().url().max(2_000).nullable().optional(),
  })
  .strict();
const cartLineResponseSchema = z
  .object({
    variantId: z.string().min(1).max(300),
    quantity: z.number().int().positive().max(1_000),
    slug: z.string().max(300),
    name: z.string().max(500),
    sku: z.string().max(300),
    type: z.string().max(200),
    finish: z.string().max(200),
    price: z.number().finite().nonnegative(),
    currencyCode: z.string().length(3).optional(),
    thumbnail: z.string().max(2_000).optional(),
    availableQuantity: z
      .number()
      .int()
      .nonnegative()
      .max(1_000_000)
      .nullable()
      .optional(),
  })
  .strict();
export const cartResumeResponseSchema = z
  .object({
    lines: z.array(cartLineResponseSchema).max(100),
    cartId: z.string().max(300).nullable(),
    source: z.enum(["local", "server"]),
    available: z.boolean(),
    stale: z.boolean(),
    skipped: z.boolean().optional(),
    error: z.string().max(100).optional(),
  })
  .strict();
const customerMarketingPreferenceSchema = z
  .object({
    channel: z.enum([
      "email",
      "order_updates",
      "back_in_stock",
      "promotions",
      "wallet",
      "platform_updates",
    ]),
    consent_status: z.enum(["subscribed", "unsubscribed"]),
    source: z.string().min(1).max(120),
    consented_at: z.string().datetime().nullable(),
    unsubscribed_at: z.string().datetime().nullable(),
    updated_at: z.string().datetime(),
  })
  .strict();
export const accountMarketingPreferencesResponseSchema = z
  .object({
    preference: customerMarketingPreferenceSchema.nullable(),
    preferences: z.array(customerMarketingPreferenceSchema).max(6),
  })
  .strict();
const customerOrderPreferenceSchema = z
  .object({
    organization_id: z.string().max(200).optional(),
    customer_email: z.string().email().max(320).optional(),
    out_of_stock_action: z.enum([
      "remove_and_continue",
      "cancel_order",
      "ask_me",
    ]),
    updated_at: z.string().datetime().optional(),
  })
  .strict();
export const accountOrderPreferencesResponseSchema = z
  .object({
    preference: customerOrderPreferenceSchema,
  })
  .strict();
export const cartReconcileRequestSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            variantId: z.string().trim().min(1).max(200),
            quantity: z.number().int().min(1).max(999),
          })
          .strict(),
      )
      .max(50),
  })
  .strict();
export const cronBackInStockResponseSchema = z
  .object({
    ok: z.literal(true),
    sent: z.number().int().nonnegative().max(100),
    failed: z.number().int().nonnegative().max(100),
    inspected: z.number().int().nonnegative().max(100),
  })
  .strict();
export const cronCampaignsResponseSchema = z
  .object({
    processed: z.number().int().nonnegative().max(1),
    scheduled: z.number().int().nonnegative().optional(),
    sent: z.number().int().nonnegative().max(100_000).optional(),
    failed: z.boolean().optional(),
    skipped: z.boolean().optional(),
    retrying: z.boolean().optional(),
  })
  .strict();
export const accountProfilePatchResponseSchema = z
  .object({
    ok: z.literal(true),
    updatedAt: z.string().datetime().optional(),
  })
  .strict();
export const backInStockResponseSchema = z
  .object({ ok: z.literal(true) })
  .strict();
export const simpleOkResponseSchema = z
  .object({ ok: z.literal(true) })
  .strict();
export const newsletterConfirmResponseSchema = z
  .object({ ok: z.literal(true), suppressed: z.boolean().optional() })
  .strict();
export const cartLineMutationResponseSchema = z
  .object({
    ok: z.literal(true),
    updated: z.number().int().nonnegative().max(100).optional(),
    removed: z.number().int().nonnegative().max(100).optional(),
    skipped: z.boolean().optional(),
  })
  .strict();
export const cartBindResponseSchema = z
  .object({ ok: z.literal(true) })
  .strict();
export const cartMergeResponseSchema = z
  .object({
    ok: z.literal(true),
    cartId: z.string().min(1).max(300),
    lines: z.array(cartLineResponseSchema).max(100),
    replayed: z.boolean().optional(),
  })
  .strict();
const cartReconcileLineSchema = cartLineResponseSchema
  .extend({ status: z.enum(["current", "over_limit"]) })
  .strict();
export const cartReconcileResponseSchema = z
  .object({
    ok: z.literal(true),
    reconciledAt: z.string().datetime(),
    lines: z.array(cartReconcileLineSchema).max(50),
    currency: z.string().length(3),
    cartTotal: z.number().finite().nonnegative(),
  })
  .strict();
export const cartReconcileErrorResponseSchema = z
  .object({
    error: z.literal("Catalog reconciliation is temporarily unavailable"),
    lines: z
      .array(
        z
          .object({
            variantId: z.string().min(1).max(200),
            status: z.literal("error"),
          })
          .strict(),
      )
      .max(50),
  })
  .strict();
const cartAbandonmentLineSchema = z
  .object({
    variantId: z.string().max(200).optional(),
    quantity: z.number().int().nonnegative().max(999).optional(),
    price: z.number().finite().nonnegative().max(1_000_000_000).optional(),
  })
  .passthrough();
export const cartAbandonmentRequestSchema = z
  .object({
    email: z.string().max(320).nullable().optional(),
    lines: z.array(cartAbandonmentLineSchema).max(50).optional(),
    path: z.string().max(2_000).nullable().optional(),
    referrer: z.string().max(2_000).nullable().optional(),
    clientTimestamp: z.string().max(200).nullable().optional(),
  })
  .passthrough();
export const cmsFormSubmissionResponseSchema = z
  .object({
    ok: z.literal(true),
    id: z.string().min(1).max(200).optional(),
    delivery: z.literal("recorded").optional(),
  })
  .strict();
export const cmsPreviewResponseSchema = z.union([
  z
    .object({
      kind: z.literal("page"),
      data: z.lazy(() => adminCmsPageResponseSchema.shape.data),
    })
    .strict(),
  z
    .object({
      kind: z.literal("blog"),
      data: z.lazy(() => adminCmsBlogResponseSchema.shape.data),
    })
    .strict(),
]);
export const devDiagnosticsResponseSchema = z
  .object({
    diagnostics: z
      .object({
        process: z
          .object({
            pid: z.number().int().positive(),
            uptimeSeconds: z.number().finite().nonnegative(),
            rssBytes: z.number().int().nonnegative(),
            heapUsedBytes: z.number().int().nonnegative(),
            heapTotalBytes: z.number().int().nonnegative(),
            externalBytes: z.number().int().nonnegative(),
            arrayBuffersBytes: z.number().int().nonnegative(),
          })
          .strict(),
        eventLoop: z
          .object({
            sampleMs: z.number().int().min(10).max(100),
            meanMs: z.number().finite().nonnegative().nullable(),
            maxMs: z.number().finite().nonnegative().nullable(),
            p99Ms: z.number().finite().nonnegative().nullable(),
          })
          .strict(),
        activeSseClients: z.number().int().nonnegative().max(10_000),
      })
      .strict(),
  })
  .strict();
export const reviewHelpfulResponseSchema = z
  .object({
    ok: z.literal(true),
    helpful_votes: z.number().int().nonnegative().max(1_000_000),
  })
  .strict();
export const accountPrivacyErasureResponseSchema = z
  .object({ ok: z.literal(true) })
  .strict();
export const cartAttachCustomerResponseSchema = z.union([
  z.object({ ok: z.literal(false), skipped: z.literal(true) }).strict(),
  z
    .object({ ok: z.literal(true), cartId: z.string().min(1).max(300) })
    .strict(),
]);
export const commerceInvalidationResponseSchema = z
  .object({
    ok: z.literal(true),
    scope: z.enum(["commerce", "cms"]),
    classification: z.enum([
      "editorial_only",
      "merchandising_only",
      "sellability_affecting",
      "checkout_affecting",
    ]),
    revalidatedTags: z.array(z.string().max(300)).max(100),
    revalidatedPaths: z.array(z.string().max(500)).max(100),
    invalidatedAttempts: z.number().int().nonnegative().max(200),
  })
  .strict();
const boundedExportArraysSchema = z
  .record(z.string().max(120), z.array(z.unknown()).max(5_000))
  .superRefine((value, ctx) => {
    if (Object.keys(value).length > 20)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Too many export collections",
      });
  });
export const accountPrivacyExportResponseSchema = z
  .object({
    email: z.string().email().max(320),
    exportedAt: z.string().datetime(),
    app: boundedExportArraysSchema,
    limits: z
      .record(z.string().max(120), z.number().int().nonnegative().max(10_000))
      .superRefine((value, ctx) => {
        if (Object.keys(value).length > 30)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Too many export limits",
          });
      }),
  })
  .strict();
export const reviewCsrfResponseSchema = z
  .object({ token: z.string().min(20).max(512) })
  .strict();
const storefrontReviewRowSchema = z
  .object({
    id: z.string().min(1).max(200),
    rating: z.number().int().min(1).max(5),
    author_name: z.string().max(120),
    image_url: z.string().max(8192).nullable(),
    body: z.string().max(2_000),
    created_at: z.string().datetime(),
    product_slug: z.string().min(1).max(240),
    webcake_product_id: z.string().max(200).nullable(),
    is_verified_buyer: z.boolean(),
    helpful_votes: z.number().int().nonnegative().max(1_000_000),
  })
  .strict();
export const storefrontReviewsResponseSchema = z
  .object({
    reviews: z.array(storefrontReviewRowSchema).max(100),
    nextCursor: z.string().max(500).nullable(),
  })
  .strict();
export const storefrontReviewCreateResponseSchema = z
  .object({
    ok: z.literal(true),
    status: z.literal("pending"),
    isVerifiedBuyer: z.boolean(),
  })
  .strict();
const boundedProductMetadataSchema = z
  .record(z.string().max(128), z.unknown())
  .superRefine((value, ctx) => {
    if (Object.keys(value).length > 100)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Product metadata has too many fields",
      });
  });
const storefrontProductVariantResponseSchema = z
  .object({
    id: z.string().min(1).max(200),
    productId: z.string().min(1).max(200),
    sku: z.string().max(160),
    barcode: z.string().max(160).nullable(),
    type: z.string().max(120),
    finish: z.string().max(120),
    pickupConfig: z.string().max(120),
    bodyWood: z.string().max(120),
    condition: z.string().max(120),
    skillLevel: z.string().max(120),
    shippingSpeed: z.string().max(120),
    price: z.number().finite().nonnegative(),
    currencyCode: z.string().max(12).optional(),
    compareAtPrice: z.number().finite().nonnegative().nullable(),
    cost: z.null(),
    manageInventory: z.boolean(),
    inventoryQuantity: z.number().int().nonnegative().nullable(),
    isActive: z.boolean(),
  })
  .strict();
const storefrontProductResponseSchema = z
  .object({
    id: z.string().min(1).max(200),
    slug: z.string().min(1).max(240),
    name: z.string().min(1).max(240),
    description: z.string().max(100_000).nullable(),
    category: z.string().max(200).nullable(),
    status: z.string().max(80),
    brand: z.string().max(200).nullable(),
    tags: z.array(z.string().max(80)).max(50),
    createdAt: z.string().datetime().nullable(),
    attributes: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(200),
            value: z.string().max(2_000),
          })
          .strict(),
      )
      .max(100),
    isBestSeller: z.boolean(),
    images: z
      .array(
        z
          .object({
            id: z.string().max(200),
            productId: z.string().max(200),
            imageUrl: z.string().max(8192),
            sortOrder: z.number().int().nonnegative(),
            altText: z.string().max(500).optional(),
          })
          .strict(),
      )
      .max(100),
    gallerySlides: z
      .array(
        z.union([
          z
            .object({
              kind: z.literal("image"),
              url: z.string().max(8192),
              altText: z.string().max(500).optional(),
            })
            .strict(),
          z
            .object({ kind: z.literal("video"), url: z.string().max(8192) })
            .strict(),
        ]),
      )
      .max(100),
    variants: z.array(storefrontProductVariantResponseSchema).max(500),
    videoUrl: z.string().max(8192).nullable(),
    weightKg: z.number().finite().nonnegative().nullable(),
    dimensionsLabel: z.string().max(200).nullable(),
    material: z.string().max(200).nullable(),
    lifestyleImageUrl: z.string().max(8192).nullable(),
    hotspots: z
      .array(
        z
          .object({
            xPct: z.number().finite().min(0).max(100),
            yPct: z.number().finite().min(0).max(100),
            productSlug: z.string().max(240),
            label: z.string().max(200).optional(),
          })
          .strict(),
      )
      .max(100),
    relatedHandles: z.array(z.string().max(240)).max(100),
    seoDescription: z.string().max(10_000).nullable(),
    guitarSpecs: boundedProductMetadataSchema.nullable(),
    audioDemos: z
      .array(
        z
          .object({
            url: z.string().max(8192),
            title: z.string().max(240),
            description: z.string().max(2_000).optional(),
            durationSeconds: z.number().finite().nonnegative().optional(),
          })
          .strict(),
      )
      .max(100),
    trustContent: boundedProductMetadataSchema.nullable(),
  })
  .strict();
export const shopProductResponseSchema = z
  .object({ product: storefrontProductResponseSchema })
  .strict();
export const cartBindTokenResponseSchema = z
  .object({ token: z.string().trim().min(16).max(512) })
  .strict();
const cmsPageMutationResponseRowSchema = z
  .object({
    id: z.string().uuid(),
    page_id: z.string().uuid(),
    organization_id: z.string().min(1).max(200),
    revision: z.number().int().positive(),
    sequence: z.number().int().nonnegative(),
    mutation: z
      .record(z.string().max(128), z.unknown())
      .superRefine((value, ctx) => {
        if (Object.keys(value).length > 100)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Mutation has too many fields",
          });
      }),
    created_at: z.string().datetime(),
  })
  .strict();
export const cmsPageMutationsResponseSchema = z
  .object({ data: z.array(cmsPageMutationResponseRowSchema).max(1_000) })
  .strict();
const storefrontProfileStatusSchema = z
  .object({
    displayName: z.string().nullable(),
    phone: z.string().nullable(),
    avatarUrl: z.string().nullable(),
    shippingAddresses: z.array(z.unknown()),
    updatedAt: z.string().nullable().optional(),
  })
  .strict();
export const accountProfileStatusResponseSchema = z.union([
  z
    .object({ authenticated: z.literal(false), complete: z.literal(false) })
    .strict(),
  z
    .object({
      authenticated: z.literal(true),
      available: z.literal(false),
      error: z.string(),
    })
    .strict(),
  z
    .object({
      authenticated: z.literal(true),
      available: z.literal(true),
      complete: z.boolean(),
      missingFields: z.array(z.string()),
      profile: storefrontProfileStatusSchema.nullable(),
    })
    .strict(),
]);
const adminWorkflowEntityRowSchema = z
  .object({
    id: z.string(),
    entity_type: z.string(),
    entity_id: z.string(),
    state: z.string(),
    previous_state: z.string().nullable(),
    notes: z.string().nullable(),
    actor_email: z.string().email().nullable(),
    updated_at: z.string().datetime(),
  })
  .strict();
export const adminWorkflowEntitiesResponseSchema = z
  .object({
    rows: z.array(adminWorkflowEntityRowSchema).max(200),
  })
  .strict();
export const adminWorkflowTransitionResponseSchema = z
  .object({ state: z.string().min(1).max(80) })
  .strict();
const cmsAnnouncementResponseRowSchema = z
  .object({
    id: z.string(),
    body: z.string(),
    bodyFormat: z.enum(["plain", "html"]),
    linkUrl: z.string().nullable(),
    linkLabel: z.string().nullable(),
    dismissible: z.boolean(),
    startsAt: z.string().nullable(),
    endsAt: z.string().nullable(),
    locale: z.string(),
    priority: z.number().int(),
    stackGroup: z.string().nullable(),
    regionCode: z.string().nullable(),
  })
  .strict();
const cmsAnnouncementAnalyticsSchema = z.record(
  z.string(),
  z
    .object({
      impressions: z.number().int().nonnegative(),
      clicks: z.number().int().nonnegative(),
      dismisses: z.number().int().nonnegative(),
    })
    .strict(),
);
export const adminCmsAnnouncementResponseSchema = z
  .object({
    data: z
      .object({
        rows: z.array(cmsAnnouncementResponseRowSchema).max(500),
        analytics: cmsAnnouncementAnalyticsSchema,
      })
      .strict(),
  })
  .strict();
const cmsOutputNavLinkSchema: z.ZodType<unknown> = z.lazy(() =>
  z
    .object({
      href: z.string(),
      label: z.string(),
      badge: z.string().optional(),
      iconKey: z.string().optional(),
      startsAt: z.string().optional(),
      endsAt: z.string().optional(),
      featured: z
        .object({
          href: z.string(),
          label: z.string(),
          imageUrl: z.string().optional(),
        })
        .strict()
        .optional(),
      children: z.array(cmsOutputNavLinkSchema).max(50).optional(),
    })
    .strict(),
);
const cmsOutputNavigationPayloadSchema = z
  .object({
    headerLinks: z.array(cmsOutputNavLinkSchema).max(100),
    headerLinksMobile: z.array(cmsOutputNavLinkSchema).max(100),
    footerColumns: z
      .array(
        z
          .object({
            title: z.string(),
            links: z.array(cmsOutputNavLinkSchema).max(100),
          })
          .strict(),
      )
      .max(50),
    footerBottomLinks: z.array(cmsOutputNavLinkSchema).max(100),
    socialLinks: z
      .array(
        z
          .object({
            href: z.string(),
            label: z.string(),
            network: z.string().optional(),
          })
          .strict(),
      )
      .max(50),
  })
  .strict();
export const adminCmsNavigationResponseSchema = z
  .object({
    data: cmsOutputNavigationPayloadSchema,
    meta: z.object({ hasDraft: z.boolean() }).strict(),
  })
  .strict();
const cmsPresetBlockResponseSchema = z
  .object({
    id: z.string(),
    type: z.string(),
    props: z.record(z.string(), z.unknown()),
  })
  .strict();
const cmsPresetRowResponseSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    blocks: z.array(cmsPresetBlockResponseSchema).max(100),
    created_at: z.string(),
  })
  .strict();
export const adminCmsBlockPresetsResponseSchema = z
  .object({ data: z.array(cmsPresetRowResponseSchema).max(500) })
  .strict();
export const adminCmsBlockPresetResponseSchema = z
  .object({ data: cmsPresetRowResponseSchema })
  .strict();
const cmsRedirectResponseRowSchema = z
  .object({
    id: z.string(),
    from_path: z.string(),
    to_path: z.string(),
    status_code: z.union([
      z.literal(301),
      z.literal(302),
      z.literal(307),
      z.literal(308),
    ]),
    active: z.boolean(),
    preserve_query: z.boolean(),
    created_at: z.string(),
  })
  .strict();
export const adminCmsRedirectsResponseSchema = z
  .object({ data: z.array(cmsRedirectResponseRowSchema).max(5_000) })
  .strict();
export const adminCmsRedirectResponseSchema = z
  .object({ data: cmsRedirectResponseRowSchema })
  .strict();
export const adminCmsRedirectBulkResponseSchema = z
  .object({
    data: z.object({ updated: z.number().int().min(0).max(200) }).strict(),
  })
  .strict();
export const adminCmsRedirectImportResponseSchema = z
  .object({
    data: z
      .object({
        imported: z.number().int().min(0).max(1_000),
        warnings: z.array(z.string().max(500)).max(100),
      })
      .strict(),
  })
  .strict();
const cmsRedirectChainItemSchema = cmsRedirectResponseRowSchema.pick({
  from_path: true,
  to_path: true,
  status_code: true,
  preserve_query: true,
});
const cmsRedirectResolveBaseSchema = z
  .object({
    chain: z.array(cmsRedirectChainItemSchema).max(16),
    duplicate_from_warnings: z.array(z.string()).max(5_000),
  })
  .strict();
export const adminCmsRedirectResolveResponseSchema = z
  .object({
    data: z.union([
      cmsRedirectResolveBaseSchema
        .extend({
          loop: z.literal(true),
          resolved: z.boolean().optional(),
          final_path: z.string().optional(),
          final_url: z.string().optional(),
          status_code: z.number().int().optional(),
        })
        .strict(),
      cmsRedirectResolveBaseSchema
        .extend({ resolved: z.literal(false), final_path: z.string() })
        .strict(),
      cmsRedirectResolveBaseSchema
        .extend({
          resolved: z.literal(true),
          final_url: z.string(),
          status_code: z.number().int(),
        })
        .strict(),
    ]),
  })
  .strict();
const cmsPageBlockResponseSchema = z.record(z.string().max(80), z.unknown());
const cmsPageNodeResponseSchema = z.record(z.string().max(80), z.unknown());
const cmsPageResponseRowSchema = z
  .object({
    id: z.string().min(1).max(200),
    organization_id: z.string().nullable(),
    slug: z.string().min(1).max(160),
    locale: z.string().min(2).max(16),
    page_type: z.enum(["static", "landing", "legal"]),
    title: z.string().max(240),
    body: z.string().max(500_000),
    blocks: z.array(cmsPageBlockResponseSchema).max(200),
    tree: z.array(cmsPageNodeResponseSchema).max(1_000),
    mutations: z
      .array(z.record(z.string().max(80), z.unknown()))
      .max(500)
      .optional(),
    status: z.enum(["draft", "published", "scheduled"]),
    published_at: z.string().nullable(),
    scheduled_publish_at: z.string().nullable(),
    preview_token: z.string().nullable(),
    meta_title: z.string().nullable(),
    meta_description: z.string().nullable(),
    canonical_url: z.string().nullable(),
    og_image_url: z.string().nullable(),
    json_ld: z.unknown().nullable(),
    version: z.number().int().positive(),
    created_at: z.string(),
    updated_at: z.string(),
    parent_slug: z.string().nullable(),
    breadcrumb_label: z.string().nullable(),
  })
  .strict();
export const adminCmsPagesResponseSchema = z
  .object({ data: z.array(cmsPageResponseRowSchema).max(500) })
  .strict();
export const adminCmsPageResponseSchema = z
  .object({ data: cmsPageResponseRowSchema })
  .strict();
const cmsBlogResponseRowSchema = z
  .object({
    id: z.string().min(1).max(200),
    slug: z.string().min(1).max(160),
    locale: z.string().min(2).max(16),
    title: z.string().min(1).max(240),
    excerpt: z.string().max(1_000),
    body: z.string().max(500_000),
    cover_image_url: z.string().nullable(),
    author_name: z.string().nullable(),
    tags: z.array(z.string().max(80)).max(50),
    status: z.enum(["draft", "published", "scheduled"]),
    published_at: z.string().nullable(),
    scheduled_publish_at: z.string().nullable(),
    preview_token: z.string().nullable(),
    meta_title: z.string().nullable(),
    meta_description: z.string().nullable(),
    canonical_url: z.string().nullable(),
    og_image_url: z.string().nullable(),
    rss_include: z.boolean(),
    json_ld: z.unknown().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .strict();
export const adminCmsBlogsResponseSchema = z
  .object({ data: z.array(cmsBlogResponseRowSchema).max(500) })
  .strict();
export const adminCmsBlogResponseSchema = z
  .object({ data: cmsBlogResponseRowSchema })
  .strict();
const cmsExperimentResponseRowSchema = z
  .object({
    id: z.string().min(1).max(200),
    organization_id: z.string().nullable(),
    experiment_key: z.string().min(1).max(120),
    name: z.string().max(240),
    variants: z.array(z.record(z.string().max(80), z.unknown())).max(20),
    active: z.boolean(),
    updated_at: z.string(),
    starts_at: z.string().nullable(),
    ends_at: z.string().nullable(),
    traffic_cap_pct: z.number().min(0).max(100).nullable(),
    target_page_slug: z.string().nullable(),
    target_component_key: z.string().nullable(),
    impressions: z.number().int().nonnegative(),
    conversions: z.number().int().nonnegative(),
  })
  .strict();
export const adminCmsExperimentsResponseSchema = z
  .object({ data: z.array(cmsExperimentResponseRowSchema).max(500) })
  .strict();
export const adminCmsExperimentResponseSchema = z
  .object({ data: cmsExperimentResponseRowSchema })
  .strict();
const cmsFormSettingsResponseRowSchema = z
  .object({
    id: z.string().min(1).max(200),
    webhook_url: z.string().nullable(),
    notify_email: z.string().email().nullable(),
    updated_at: z.string(),
  })
  .strict();
export const adminCmsFormSettingsResponseSchema = z
  .object({ data: cmsFormSettingsResponseRowSchema.nullable() })
  .strict();
const cmsFormSubmissionResponseRowSchema = z
  .object({
    id: z.string().min(1).max(200),
    form_key: z.string().min(1).max(80),
    payload: z.record(z.string().max(120), z.unknown()),
    created_at: z.string(),
    ip_hash: z.string().nullable(),
    read_at: z.string().nullable(),
    assigned_to: z.string().nullable(),
    spam_score: z.number().min(0).max(1),
  })
  .strict();
export const adminCmsFormSubmissionsResponseSchema = z
  .object({
    data: z.array(cmsFormSubmissionResponseRowSchema).max(200),
    meta: z.object({ total: z.number().int().nonnegative() }).strict(),
  })
  .strict();
export const adminCmsFormSubmissionResponseSchema = z
  .object({ data: cmsFormSubmissionResponseRowSchema })
  .strict();
const cmsMediaRowResponseSchema = z
  .object({
    id: z.string().min(1).max(200),
    storage_path: z.string().min(1).max(512),
    public_url: z.string().url().max(2048),
    alt_text: z.string().max(500).nullable(),
    mime_type: z.string().max(120).nullable(),
    width: z.number().int().nonnegative().nullable(),
    height: z.number().int().nonnegative().nullable(),
    created_at: z.string(),
    deleted_at: z.string().nullable(),
    display_name: z.string().max(160).nullable(),
    byte_size: z.number().int().nonnegative().nullable(),
    tags: z.array(z.string().max(80)).max(50),
    organization_id: z.string().min(1).max(200),
  })
  .strict();
export const adminCmsMediaResponseSchema = z
  .object({ data: z.array(cmsMediaRowResponseSchema).max(500) })
  .strict();
export const adminCmsMediaItemResponseSchema = z
  .object({ data: cmsMediaRowResponseSchema })
  .strict();
export const adminCmsMediaDetailResponseSchema = z
  .object({
    data: z.union([
      cmsMediaRowResponseSchema,
      z
        .object({
          row: cmsMediaRowResponseSchema,
          refs: z
            .array(
              z
                .object({
                  source: z.string().max(120),
                  detail: z.string().max(500),
                })
                .strict(),
            )
            .max(1_000),
        })
        .strict(),
    ]),
  })
  .strict();
export const adminCmsMediaDeleteResponseSchema = z
  .object({
    ok: z.literal(true),
    storageCleanup: z.enum(["skipped", "removed"]),
  })
  .strict();
export const adminCmsComponentDeleteResponseSchema = z
  .object({
    data: z.object({ archived: z.literal(true) }).strict(),
  })
  .strict();
const adminCmsCategoryContentRowSchema = z
  .object({
    id: z.string().uuid(),
    organization_id: z.string(),
    collection_id: z.string().nullable(),
    collection_handle: z.string(),
    locale: z.string(),
    intro_html: z.string(),
    banner_url: z.string().nullable(),
    banner_alt: z.string().nullable(),
    blocks: z.array(z.unknown()).max(500),
    updated_at: z.string().datetime(),
  })
  .strict();
export const adminCmsCategoryContentResponseSchema = z
  .object({ data: adminCmsCategoryContentRowSchema })
  .strict();
export const adminCmsCategoryContentsResponseSchema = z
  .object({
    data: z.array(adminCmsCategoryContentRowSchema).max(100),
    limit: z.number().int().positive().max(100),
  })
  .strict();
const adminCmsComponentDefinitionRowSchema = z
  .object({
    id: z.string(),
    organization_id: z.string(),
    component_key: z.string(),
    definition: z.record(z.string(), z.unknown()),
    version: z.number().int().positive(),
    status: z.enum(["draft", "published", "archived"]),
    created_by: z.string().nullable(),
    updated_by: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .strict();
export const adminCmsComponentResponseSchema = z
  .object({
    data: adminCmsComponentDefinitionRowSchema,
  })
  .strict();
export const adminCmsComponentsResponseSchema = z
  .object({
    data: z.array(z.record(z.string(), z.unknown())).max(500),
    meta: z
      .object({
        version: z.number().int().positive(),
        contract: z.literal("cms-component-editor-v2"),
        source: z.enum(["organization", "platform-data-defaults"]),
        records: z
          .array(
            z
              .object({
                id: z.string(),
                version: z.number().int().positive(),
                status: z.enum(["draft", "published", "archived"]),
              })
              .strict(),
          )
          .max(500),
      })
      .strict(),
  })
  .strict();
export const adminMutationOkResponseSchema = z
  .object({ ok: z.literal(true) })
  .strict();
export const adminCmsBlogBulkResponseSchema = z
  .object({ ok: z.literal(true), deleted: z.number().int().min(0).max(200) })
  .strict();
export const adminReviewMutationResponseSchema = z
  .object({
    ok: z.literal(true),
    review: z
      .object({
        id: z.string().min(1).max(200),
        status: z.enum(["approved", "rejected", "hidden", "pending"]),
      })
      .strict(),
  })
  .strict();
export const adminCampaignResponseSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    type: z.enum(["winback", "birthday", "first_purchase", "upsell", "custom"]),
    segment_id: z.string().nullable(),
    subject: z.string().nullable(),
    body_template: z.string().nullable(),
    channel: z.literal("email"),
    is_active: z.boolean(),
    last_run_at: z.string().datetime().nullable(),
    schedule_cron: z.string().nullable(),
    created_at: z.string().datetime(),
    organization_id: z.string().nullable(),
  })
  .strict();
export const adminCampaignsResponseSchema = z
  .object({
    data: z.array(adminCampaignResponseSchema).max(500),
  })
  .strict();
export const adminCampaignResponseEnvelopeSchema = z
  .object({ data: adminCampaignResponseSchema })
  .strict();
export const adminCampaignPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    subject: z.string().trim().max(240).nullable().optional(),
    body_template: z.string().max(100_000).nullable().optional(),
    is_active: z.boolean().optional(),
    schedule_cron: z.string().trim().max(120).nullable().optional(),
    segment_id: z.string().uuid().nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one campaign field is required",
  });
const adminEmployeeResponseSchema = z
  .object({
    id: z.string(),
    user_id: z.string().nullable(),
    full_name: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    role: z.enum(["admin", "manager", "cashier", "staff"]),
    is_active: z.boolean(),
    hired_at: z.string().nullable(),
    metadata: z.record(z.string(), z.unknown()),
    created_at: z.string().datetime(),
    updated_at: z.string().datetime(),
    organization_id: z.string().nullable(),
  })
  .strict();
export const adminEmployeesResponseSchema = z
  .object({
    data: z.array(adminEmployeeResponseSchema).max(500),
  })
  .strict();
export const adminEmployeeResponseEnvelopeSchema = z
  .object({ data: adminEmployeeResponseSchema })
  .strict();
export const adminEmployeeDeleteResponseSchema = z
  .object({ success: z.literal(true) })
  .strict();
export const adminPinSetResponseSchema = z
  .object({ success: z.literal(true) })
  .strict();
export const adminPinVerifyResponseSchema = z
  .object({ valid: z.boolean() })
  .strict();
export const adminCampaignExecuteResponseSchema = z.union([
  z.object({ queued: z.literal(true), jobId: z.string().min(1) }).strict(),
  z
    .object({ sent: z.number().int().nonnegative(), replayed: z.literal(true) })
    .strict(),
]);
const pancakeResourceSchema = z.enum([
  "shops",
  "orders",
  "customers",
  "products",
  "warehouses",
  "inventory_histories",
  "order_source",
  "order_tags",
  "e_invoices",
  "employees",
  "analytics_sale",
]);
export const adminPancakeIntegrationResponseSchema = z
  .object({
    configured: z.boolean(),
    provider: z.literal("pancake_pos"),
    resource: pancakeResourceSchema,
    shopId: z.string().min(1).max(200).optional(),
    data: z.unknown(),
    message: z.string().max(500).optional(),
  })
  .strict();
export const adminPancakeBindingCreateSchema = z
  .object({
    shopId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{1,128}$/),
  })
  .strict();
export const adminPancakeBindingCreateResponseSchema = z
  .object({
    ok: z.literal(true),
    shopId: z.string().min(1).max(128),
    currency: z.string().length(3),
    bindingId: z.string().min(1).max(200),
  })
  .strict();
export const adminPancakeReconcileSchema = z
  .object({
    reset: z.boolean().optional(),
    limit: z.number().int().min(1).max(100).optional(),
    updatedSince: z.string().trim().max(200).optional(),
  })
  .strict();
export const adminPancakeReconcileResponseSchema = z
  .object({
    ok: z.literal(true),
    fetched: z.number().int().nonnegative().max(100),
    applied: z.number().int().nonnegative().max(100),
    skipped: z.number().int().nonnegative().max(100),
    page: z.number().int().positive(),
    totalPages: z.number().int().positive(),
    status: z.enum(["completed", "running"]),
  })
  .strict();
const adminReviewEntrySchema = z
  .object({
    id: z.string(),
    product_slug: z.string(),
    webcake_product_id: z.string().nullable(),
    rating: z.number().int().min(1).max(5),
    author_name: z.string(),
    body: z.string(),
    status: z.enum(["pending", "approved", "rejected", "hidden"]),
    created_at: z.string().datetime(),
    customer_email: z.string().email().nullable(),
    webcake_customer_id: z.string().nullable(),
    verified_webcake_order_id: z.string().nullable(),
    moderated_by_staff_email: z.string().email().nullable(),
    is_verified_buyer: z.boolean(),
    risk_score: z.number().int().nonnegative(),
    shadow_banned: z.boolean(),
    moderated_at: z.string().datetime().nullable(),
    moderation_note: z.string().nullable(),
    open_report_count: z.number().int().nonnegative(),
  })
  .strict();
export const adminReviewsResponseSchema = z
  .object({ reviews: z.array(adminReviewEntrySchema).max(200) })
  .strict();
export const adminRequestContracts = {
  "post /auth/e2e": e2eAuthRequestSchema,
  "post /admin/campaigns": adminCampaignCreateSchema,
  "patch /admin/campaigns/{id}": adminCampaignPatchSchema,
  "put /admin/employees/{id}/pin": adminEmployeePinSchema,
  "post /admin/employees/{id}/pin": adminEmployeePinSchema,
  "post /admin/workflow/transition": adminWorkflowTransitionSchema,
  "post /admin/integrations/pancake/bindings": adminPancakeBindingCreateSchema,
  "post /admin/integrations/pancake/{shopId}/reconcile":
    adminPancakeReconcileSchema,
  "patch /account/marketing-preferences":
    accountMarketingPreferencesPatchSchema,
  "patch /account/order-preferences": accountOrderPreferencesPatchSchema,
  "post /cart/reconcile": cartReconcileRequestSchema,
  "post /cart/abandonment": cartAbandonmentRequestSchema,
  "patch /account/profile": storefrontCustomerProfilePatchSchema,
  "post /admin/employees": adminEmployeeCreateSchema,
  "patch /admin/employees/{id}": adminEmployeePatchSchema,
  "post /cart/merge": cartMergePostBodySchema,
  "post /admin/cms/block-presets": cmsPresetSchema,
  "post /admin/cms/blog": cmsBlogSchema,
  "put /admin/cms/blog/{id}": cmsBlogSchema,
  "post /admin/cms/blog/bulk": cmsBlogBulkSchema,
  "post /admin/cms/components": cmsComponentWriteSchema,
  "patch /admin/cms/components/{id}": cmsComponentWriteSchema,
  "post /admin/cms/components/{id}": cmsComponentActionSchema,
  "post /admin/cms/experiments": cmsExperimentSchema,
  "put /admin/cms/experiments/{id}": cmsExperimentSchema,
  "put /admin/cms/forms/settings": cmsFormSettingsSchema,
  "patch /admin/cms/forms/submissions/{id}": cmsFormSubmissionSchema,
  "put /admin/cms/navigation": cmsNavigationSchema,
  "post /admin/cms/pages": cmsPageSchema,
  "put /admin/cms/pages/{id}": cmsPageSchema,
  "post /admin/cms/redirects": cmsRedirectSchema,
  "put /admin/cms/redirects/{id}": cmsRedirectSchema,
  "patch /admin/cms/redirects/bulk": cmsRedirectBulkSchema,
  "post /account/privacy/erasure": storefrontPrivacyErasureConfirmationSchema,
  "post /cms/announcement/track": cmsAnnouncementTrackSchema,
  "post /cms/experiments/impression": cmsExperimentImpressionSchema,
  "post /forms/{formKey}": cmsFormSubmissionPayloadSchema,
  "post /reviews": storefrontReviewRouteSchema,
  "put /admin/cms/announcement": cmsAnnouncementSchema,
  "patch /admin/profile": adminProfilePatchSchema,
  "put /admin/runtime-settings": adminRuntimeSettingsSchema,
  "put /admin/storefront-public-metadata": adminStorefrontPublicMetadataSchema,
  "put /admin/storefront-home": adminStorefrontHomeSchema,
  "post /internal/invalidate-commerce-state":
    internalCommerceInvalidationSchema,
  "post /checkout/pancake-order": pancakeOrderRequestSchema,
  "post /cms/preview/session": cmsPreviewSessionRequestSchema,
} as const;

export const adminResponseContracts = {
  "post /auth/e2e": e2eAuthResponseSchema,
  "delete /auth/e2e": e2eAuthResponseSchema,
  "patch /admin/profile": adminProfileResponseSchema,
  "get /admin/storefront-public-metadata":
    adminStorefrontPublicMetadataResponseSchema,
  "put /admin/storefront-public-metadata":
    adminStorefrontPublicMetadataResponseSchema,
  "get /admin/runtime-settings": adminRuntimeSettingsResponseSchema,
  "put /admin/runtime-settings": adminRuntimeSettingsResponseSchema,
  "get /admin/integration-health": adminIntegrationHealthResponseSchema,
  "get /admin/roles": adminRolesResponseSchema,
  "get /auth/session": authSessionResponseSchema,
  "get /health": healthResponseSchema,
  "get /health/sop": healthSopResponseSchema,
  "get /shop/search-suggest": searchSuggestionsResponseSchema,
  "get /catalog/product-default-variant": catalogDefaultVariantResponseSchema,
  "get /cart/resume": cartResumeResponseSchema,
  "get /account/marketing-preferences":
    accountMarketingPreferencesResponseSchema,
  "patch /account/marketing-preferences":
    accountMarketingPreferencesResponseSchema,
  "get /account/order-preferences": accountOrderPreferencesResponseSchema,
  "patch /account/order-preferences": accountOrderPreferencesResponseSchema,
  "get /cron/back-in-stock": cronBackInStockResponseSchema,
  "get /cron/campaigns": cronCampaignsResponseSchema,
  "patch /account/profile": accountProfilePatchResponseSchema,
  "post /back-in-stock": backInStockResponseSchema,
  "post /cms/announcement/track": simpleOkResponseSchema,
  "post /cms/experiments/impression": simpleOkResponseSchema,
  "post /newsletter/unsubscribe": simpleOkResponseSchema,
  "post /newsletter": simpleOkResponseSchema,
  "get /newsletter/confirm": newsletterConfirmResponseSchema,
  "delete /cart/line": cartLineMutationResponseSchema,
  "put /cart/line": cartLineMutationResponseSchema,
  "post /cart/bind": cartBindResponseSchema,
  "post /cart/merge": cartMergeResponseSchema,
  "post /cart/reconcile": cartReconcileResponseSchema,
  "post /cart/abandonment": simpleOkResponseSchema,
  "post /reviews/helpful/{id}": reviewHelpfulResponseSchema,
  "post /account/privacy/erasure": accountPrivacyErasureResponseSchema,
  "post /cart/attach-customer": cartAttachCustomerResponseSchema,
  "post /internal/invalidate-commerce-state":
    commerceInvalidationResponseSchema,
  "post /checkout/pancake-order": pancakeOrderResponseSchema,
  "post /cms/preview/session": cmsPreviewSessionResponseSchema,
  "get /account/privacy/export": accountPrivacyExportResponseSchema,
  "post /forms/{formKey}": cmsFormSubmissionResponseSchema,
  "get /cms/preview": cmsPreviewResponseSchema,
  "get /internal/dev-diagnostics": devDiagnosticsResponseSchema,
  "get /reviews/csrf": reviewCsrfResponseSchema,
  "get /reviews": storefrontReviewsResponseSchema,
  "post /reviews": storefrontReviewCreateResponseSchema,
  "get /shop/product": shopProductResponseSchema,
  "get /cart/bind-token": cartBindTokenResponseSchema,
  "get /admin/cms/pages/{id}/mutations": cmsPageMutationsResponseSchema,
  "get /account/profile/status": accountProfileStatusResponseSchema,
  "get /admin/workflow/entities": adminWorkflowEntitiesResponseSchema,
  "post /admin/workflow/transition": adminWorkflowTransitionResponseSchema,
  "get /admin/cms/announcement": adminCmsAnnouncementResponseSchema,
  "put /admin/cms/announcement": adminCmsAnnouncementResponseSchema,
  "delete /admin/cms/announcement": adminMutationOkResponseSchema,
  "get /admin/cms/navigation": adminCmsNavigationResponseSchema,
  "put /admin/cms/navigation": adminCmsNavigationResponseSchema,
  "get /admin/cms/block-presets": adminCmsBlockPresetsResponseSchema,
  "post /admin/cms/block-presets": adminCmsBlockPresetResponseSchema,
  "delete /admin/cms/block-presets/{id}": adminMutationOkResponseSchema,
  "get /admin/cms/redirects": adminCmsRedirectsResponseSchema,
  "post /admin/cms/redirects": adminCmsRedirectResponseSchema,
  "put /admin/cms/redirects/{id}": adminCmsRedirectResponseSchema,
  "delete /admin/cms/redirects/{id}": adminMutationOkResponseSchema,
  "patch /admin/cms/redirects/bulk": adminCmsRedirectBulkResponseSchema,
  "post /admin/cms/redirects/import": adminCmsRedirectImportResponseSchema,
  "get /admin/cms/redirects/resolve": adminCmsRedirectResolveResponseSchema,
  "get /admin/cms/pages": adminCmsPagesResponseSchema,
  "post /admin/cms/pages": adminCmsPageResponseSchema,
  "get /admin/cms/pages/{id}": adminCmsPageResponseSchema,
  "put /admin/cms/pages/{id}": adminCmsPageResponseSchema,
  "get /admin/cms/blog": adminCmsBlogsResponseSchema,
  "post /admin/cms/blog": adminCmsBlogResponseSchema,
  "get /admin/cms/blog/{id}": adminCmsBlogResponseSchema,
  "put /admin/cms/blog/{id}": adminCmsBlogResponseSchema,
  "delete /admin/cms/pages/{id}": adminMutationOkResponseSchema,
  "delete /admin/cms/blog/{id}": adminMutationOkResponseSchema,
  "get /admin/cms/experiments": adminCmsExperimentsResponseSchema,
  "post /admin/cms/experiments": adminCmsExperimentResponseSchema,
  "put /admin/cms/experiments/{id}": adminCmsExperimentResponseSchema,
  "get /admin/cms/forms/settings": adminCmsFormSettingsResponseSchema,
  "put /admin/cms/forms/settings": adminCmsFormSettingsResponseSchema,
  "get /admin/cms/forms/submissions": adminCmsFormSubmissionsResponseSchema,
  "patch /admin/cms/forms/submissions/{id}":
    adminCmsFormSubmissionResponseSchema,
  "get /admin/cms/media": adminCmsMediaResponseSchema,
  "post /admin/cms/media": adminCmsMediaItemResponseSchema,
  "get /admin/cms/media/{id}": adminCmsMediaDetailResponseSchema,
  "patch /admin/cms/media/{id}": adminCmsMediaItemResponseSchema,
  "delete /admin/cms/media/{id}": adminCmsMediaDeleteResponseSchema,
  "delete /admin/cms/components/{id}": adminCmsComponentDeleteResponseSchema,
  "get /admin/cms/components": adminCmsComponentsResponseSchema,
  "get /admin/cms/components/{id}": adminCmsComponentResponseSchema,
  "patch /admin/cms/components/{id}": adminCmsComponentResponseSchema,
  "post /admin/cms/components": adminCmsComponentResponseSchema,
  "post /admin/cms/components/{id}": adminCmsComponentResponseSchema,
  "get /admin/cms/category-content": adminCmsCategoryContentsResponseSchema,
  "post /admin/cms/category-content": adminCmsCategoryContentResponseSchema,
  "get /admin/storefront-home": adminStorefrontHomeResponseSchema,
  "put /admin/storefront-home": adminStorefrontHomeResponseSchema,
  "get /admin/campaigns": adminCampaignsResponseSchema,
  "get /admin/campaigns/{id}": adminCampaignResponseEnvelopeSchema,
  "post /admin/campaigns": adminCampaignResponseEnvelopeSchema,
  "patch /admin/campaigns/{id}": adminCampaignResponseEnvelopeSchema,
  "get /admin/employees": adminEmployeesResponseSchema,
  "get /admin/employees/{id}": adminEmployeeResponseEnvelopeSchema,
  "post /admin/employees": adminEmployeeResponseEnvelopeSchema,
  "patch /admin/employees/{id}": adminEmployeeResponseEnvelopeSchema,
  "delete /admin/employees/{id}": adminEmployeeDeleteResponseSchema,
  "put /admin/employees/{id}/pin": adminPinSetResponseSchema,
  "post /admin/employees/{id}/pin": adminPinVerifyResponseSchema,
  "post /admin/campaigns/{id}/execute": adminCampaignExecuteResponseSchema,
  "post /admin/cms/navigation/publish": adminCmsNavigationResponseSchema,
  "post /admin/cms/blog/bulk": adminCmsBlogBulkResponseSchema,
  "patch /admin/reviews/{id}": adminReviewMutationResponseSchema,
  "post /reviews/report/{id}": adminMutationOkResponseSchema,
  "get /admin/integrations/pancake": adminPancakeIntegrationResponseSchema,
  "post /admin/integrations/pancake/bindings":
    adminPancakeBindingCreateResponseSchema,
  "post /admin/integrations/pancake/{shopId}/reconcile":
    adminPancakeReconcileResponseSchema,
  "get /admin/reviews": adminReviewsResponseSchema,
} as const;
