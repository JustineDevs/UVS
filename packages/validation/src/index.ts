import { z } from "zod";

export {
  cartMergePostBodySchema,
  cmsBlockSchema,
  cmsPagePutBodySchema,
  cmsFormSubmissionPayloadSchema,
  complianceEmailParamSchema,
  internalCustomerDataErasureBodySchema,
  internalCustomerDataExportBodySchema,
  commerceCartIdSchema,
  commerceResourceIdSchema,
  storefrontProductSlugSchema,
  storefrontReviewPostBodySchema,
  storefrontReviewsListQuerySchema,
  storefrontReturnRequestBodySchema,
  type CmsBlockInput,
} from "./http-schemas";

// Shared validation schemas

const PHILIPPINES_MOBILE_PHONE_ERROR =
  "Use a Philippine mobile (+63 or 09XXXXXXXXX).";

function buildOptionalIntegerQuerySchema(minimum: number, maximum: number) {
  return z.coerce
    .number()
    .transform((value) => Math.floor(value))
    .pipe(z.number().int().min(minimum).max(maximum))
    .optional();
}

function preprocessOptionalNonNegativeNumber(value: unknown): unknown {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return value;
  }
  return n;
}

function buildOptionalNonNegativeNumberQuerySchema() {
  return z.preprocess(
    preprocessOptionalNonNegativeNumber,
    z.number().nonnegative().optional(),
  );
}

function preprocessProductSearchQuery(value: unknown): string | undefined {
  if (value == null || value === "") {
    return undefined;
  }

  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") {
    return undefined;
  }

  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed.slice(0, 80);
}

export const productListSortSchema = z.enum([
  "newest",
  "name_asc",
  "price_asc",
  "price_desc",
]);

export const productListQuerySchema = z.object({
  limit: buildOptionalIntegerQuerySchema(1, 100),
  offset: buildOptionalIntegerQuerySchema(0, 50_000),
  category: z.string().trim().min(1).max(120).optional(),
  type: z.string().trim().min(1).max(80).optional(),
  finish: z.string().trim().min(1).max(80).optional(),
  brand: z.string().trim().min(1).max(120).optional(),
  tag: z.string().trim().min(1).max(80).optional(),
  pickupConfig: z.string().trim().min(1).max(80).optional(),
  bodyWood: z.string().trim().min(1).max(80).optional(),
  condition: z.string().trim().min(1).max(80).optional(),
  skillLevel: z.string().trim().min(1).max(80).optional(),
  shippingSpeed: z.string().trim().min(1).max(80).optional(),
  minPrice: buildOptionalNonNegativeNumberQuerySchema(),
  maxPrice: buildOptionalNonNegativeNumberQuerySchema(),
  /** Search product name or slug (ilike). */
  q: z.preprocess(
    preprocessProductSearchQuery,
    z.string().min(1).max(80).optional(),
  ),
  sort: productListSortSchema.optional(),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const orderStatusSchema = z.enum([
  "draft",
  "pending_payment",
  "paid",
  "ready_to_ship",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
]);

export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const orderChannelSchema = z.enum(["web", "pos"]);
export type OrderChannel = z.infer<typeof orderChannelSchema>;

export const userRoleSchema = z.enum(["admin", "staff", "customer"]);
export type UserRole = z.infer<typeof userRoleSchema>;

/** Default page size for shop product listing (matches storefront shop page). */
export const SHOP_PRODUCT_PAGE_SIZE = 20;

/** Philippine mobile: +639XXXXXXXXX, 639XXXXXXXXX, 09XXXXXXXXX, or 9XXXXXXXXX (10 digits after 9). */
export function isPhilippinesMobilePhone(raw: string): boolean {
  const normalized = raw.replace(/[\s-]/g, "");
  return /^(\+639|639|09|9)\d{9}$/.test(normalized);
}

const safeAddressText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !/[\u0000-\u001F\u007F<>]/u.test(value), {
      message: "Address text contains unsupported characters",
    });

const optionalAddressText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => !/[\u0000-\u001F\u007F<>]/u.test(value), {
      message: "Address text contains unsupported characters",
    });

const personName = safeAddressText(120).regex(
  /^(?=.*[\p{L}\p{M}])[\p{L}\p{M}0-9\s.'’\-]+$/u,
  "Use a name with letters and common name characters",
);

export const storefrontShippingAddressSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid address identifier")
      .optional(),
    label: optionalAddressText(60).optional(),
    isDefault: z.boolean().optional(),
    fullName: personName,
    phone: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .refine((v) => isPhilippinesMobilePhone(v), {
        message: PHILIPPINES_MOBILE_PHONE_ERROR,
      }),
    line1: safeAddressText(200),
    line2: optionalAddressText(200).optional(),
    barangay: safeAddressText(120).optional(),
    city: safeAddressText(100),
    province: safeAddressText(100),
    postalCode: z.string().trim().regex(/^\d{4}$/, "Use a 4-digit Philippine postal code"),
    country: z.string().trim().toUpperCase().refine((value) => value === "PH", "Only Philippine addresses are supported").default("PH"),
  })
  .superRefine((data, ctx) => {
    const cc = (data.country ?? "PH").toUpperCase();
    if (cc !== "PH") return;
    const b = data.barangay?.trim() ?? "";
    if (!b) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Barangay is required for Philippine addresses",
        path: ["barangay"],
      });
    }
  });

export type StorefrontShippingAddress = z.infer<
  typeof storefrontShippingAddressSchema
>;

const DEFAULT_AVATAR_HOST_PATTERNS = [
  "*.supabase.co",
  "**.supabase.co",
  "lh3.googleusercontent.com",
] as const;

function hostnameMatchesPattern(hostname: string, pattern: string): boolean {
  const normalizedHost = hostname.toLowerCase();
  const normalizedPattern = pattern.trim().toLowerCase();
  if (!normalizedPattern) return false;
  if (normalizedPattern.startsWith("**.")) {
    const root = normalizedPattern.slice(3);
    return normalizedHost === root || normalizedHost.endsWith(`.${root}`);
  }
  if (normalizedPattern.startsWith("*.")) {
    const root = normalizedPattern.slice(2);
    return (
      normalizedHost.endsWith(`.${root}`) &&
      normalizedHost.split(".").length === root.split(".").length + 1
    );
  }
  return normalizedHost === normalizedPattern;
}

export function isAllowedStorefrontAvatarUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return false;
    const configured =
      typeof process !== "undefined" && process.env.NEXT_PUBLIC_IMAGE_HOSTNAMES
        ? process.env.NEXT_PUBLIC_IMAGE_HOSTNAMES.split(",")
        : [];
    const patterns = [...DEFAULT_AVATAR_HOST_PATTERNS, ...configured];
    return patterns.some((pattern) => hostnameMatchesPattern(url.hostname, pattern));
  } catch {
    return false;
  }
}

export const storefrontCustomerProfilePatchSchema = z
  .object({
    updatedAt: z.string().datetime({ offset: true }).optional(),
    displayName: z
      .string()
      .trim()
      .max(120)
      .refine((value) => !/[\u0000-\u001F\u007F<>]/u.test(value), {
        message: "Display name contains unsupported characters",
      })
      .optional(),
    phone: z.string().trim().max(40).optional(),
    avatarUrl: z
      .string()
      .trim()
      .url()
      .max(500)
      .refine((value) => value === "" || isAllowedStorefrontAvatarUrl(value), {
        message: "Avatar URL must use an approved HTTPS image host",
      })
      .optional()
      .or(z.literal("")),
    shippingAddresses: z
      .array(storefrontShippingAddressSchema)
      .max(5)
      .optional(),
  })
  .superRefine((data, ctx) => {
    const ph = data.phone?.trim();
    if (ph && !isPhilippinesMobilePhone(ph)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: PHILIPPINES_MOBILE_PHONE_ERROR,
        path: ["phone"],
      });
    }
  });

export type StorefrontCustomerProfilePatch = z.infer<
  typeof storefrontCustomerProfilePatchSchema
>;

export {
  stockedQuantityFromVariantRaw,
  availableQuantityFromVariantRaw,
} from "./commerce-inventory-math";

export { sanitizeCmsHtml } from "./sanitize-cms-html";
export { applyCmsDomOverrides } from "./cms-dom-overrides";
