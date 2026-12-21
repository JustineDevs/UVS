import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingTableOrSchemaError } from "./supabase-errors.js";

export type PlatformRuntimeSettings = {
  maintenanceMode: boolean;
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  cmsLocale: string;
  merchantCountry: string;
  featureFlags: {
    reviews: boolean;
    experiments: boolean;
  };
  retentionDays: number;
  lowStockThreshold: number;
  rateLimits: {
    checkoutIntentPerMinute: number;
    checkoutBurstPerMinute: number;
    checkoutMaxPer15Minutes: number;
  };
  pickup: {
    name: string;
    phone: string;
    province: string;
    city: string;
    area: string;
    address: string;
  };
  policyLinks: {
    shipping: string;
    returns: string;
    terms: string;
    privacy: string;
    cookies: string;
    accessibility: string;
    warrantyPdf: string;
  };
};

type RuntimeEnv = Record<string, string | undefined>;

const DEFAULTS: PlatformRuntimeSettings = {
  maintenanceMode: false,
  storeName: "Universal Music Store",
  supportEmail: "contact@universal-music-store.store",
  supportPhone: "",
  cmsLocale: "en",
  merchantCountry: "PH",
  featureFlags: {
    reviews: true,
    experiments: true,
  },
  retentionDays: 730,
  lowStockThreshold: 1000,
  rateLimits: {
    checkoutIntentPerMinute: 24,
    checkoutBurstPerMinute: 8,
    checkoutMaxPer15Minutes: 30,
  },
  pickup: { name: "Universal Music Store", phone: "", province: "Cavite", city: "General Trias", area: "Navarro", address: "" },
  policyLinks: { shipping: "/shipping", returns: "/returns", terms: "/terms", privacy: "/privacy", cookies: "/cookies", accessibility: "/accessibility", warrantyPdf: "" },
};

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown, fallback: string, max = 320): string {
  return typeof value === "string" && value.trim().length <= max ? value.trim() : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function integer(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

function safeUrl(value: unknown, fallback: string): string {
  const candidate = text(value, fallback, 2_048);
  if (candidate.startsWith("/")) return candidate;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" ? candidate : fallback;
  } catch {
    return fallback;
  }
}

function envBool(env: RuntimeEnv, key: string, fallback: boolean): boolean {
  const value = env[key]?.trim().toLowerCase();
  return value === undefined || value === "" ? fallback : ["1", "true", "yes", "on"].includes(value);
}

function envInt(env: RuntimeEnv, key: string, fallback: number, min: number, max: number): number {
  return integer(env[key], fallback, min, max);
}

export function defaultPlatformRuntimeSettings(env: RuntimeEnv = process.env): PlatformRuntimeSettings {
  return {
    ...DEFAULTS,
    maintenanceMode: envBool(env, "NEXT_PUBLIC_MAINTENANCE_MODE", DEFAULTS.maintenanceMode),
    storeName: text(env.STORE_NAME, DEFAULTS.storeName),
    supportEmail: text(env.NEXT_PUBLIC_SUPPORT_EMAIL ?? env.RESEND_FROM_EMAIL, DEFAULTS.supportEmail),
    supportPhone: text(env.NEXT_PUBLIC_SUPPORT_PHONE, DEFAULTS.supportPhone),
    cmsLocale: text(env.NEXT_PUBLIC_CMS_LOCALE, DEFAULTS.cmsLocale, 16),
    merchantCountry: text(env.UVS_MERCHANT_COUNTRY, DEFAULTS.merchantCountry, 3).toUpperCase(),
    featureFlags: {
      reviews: envBool(env, "FEATURE_FLAG_REVIEWS", true),
      experiments: envBool(env, "FEATURE_FLAG_EXPERIMENTS", true),
    },
    retentionDays: envInt(env, "DATA_RETENTION_DAYS", 730, 1, 3_650),
    lowStockThreshold: envInt(env, "ADMIN_LOW_STOCK_THRESHOLD", 1000, 0, 10_000_000),
    rateLimits: {
      checkoutIntentPerMinute: envInt(env, "RATE_LIMIT_CHECKOUT_INTENT_MAX", 24, 1, 10_000),
      checkoutBurstPerMinute: envInt(env, "RATE_LIMIT_CHECKOUT_BURST_MAX", 8, 1, 10_000),
      checkoutMaxPer15Minutes: envInt(env, "RATE_LIMIT_CHECKOUT_MAX", 30, 1, 100_000),
    },
    pickup: {
      ...DEFAULTS.pickup,
    },
    policyLinks: {
      shipping: safeUrl(env.NEXT_PUBLIC_SHIPPING_POLICY_URL, DEFAULTS.policyLinks.shipping),
      returns: safeUrl(env.NEXT_PUBLIC_RETURNS_POLICY_URL, DEFAULTS.policyLinks.returns),
      terms: safeUrl(env.NEXT_PUBLIC_TERMS_URL, DEFAULTS.policyLinks.terms),
      privacy: safeUrl(env.NEXT_PUBLIC_PRIVACY_URL, DEFAULTS.policyLinks.privacy),
      cookies: safeUrl(env.NEXT_PUBLIC_COOKIES_URL, DEFAULTS.policyLinks.cookies),
      accessibility: safeUrl(env.NEXT_PUBLIC_ACCESSIBILITY_URL, DEFAULTS.policyLinks.accessibility),
      warrantyPdf: safeUrl(env.NEXT_PUBLIC_WARRANTY_PDF_URL, DEFAULTS.policyLinks.warrantyPdf),
    },
  };
}

export function mergePlatformRuntimeSettings(partial: unknown, env: RuntimeEnv = process.env): PlatformRuntimeSettings {
  const base = defaultPlatformRuntimeSettings(env);
  const input = record(partial);
  const flags = record(input.featureFlags);
  const limits = record(input.rateLimits);
  const pickup = record(input.pickup);
  const links = record(input.policyLinks);
  return {
    ...base,
    maintenanceMode: bool(input.maintenanceMode, base.maintenanceMode),
    storeName: text(input.storeName, base.storeName),
    supportEmail: text(input.supportEmail, base.supportEmail),
    supportPhone: text(input.supportPhone, base.supportPhone),
    cmsLocale: text(input.cmsLocale, base.cmsLocale, 16),
    merchantCountry: text(input.merchantCountry, base.merchantCountry, 3).toUpperCase(),
    featureFlags: {
      reviews: bool(flags.reviews, base.featureFlags.reviews), experiments: bool(flags.experiments, base.featureFlags.experiments),
    },
    retentionDays: integer(input.retentionDays, base.retentionDays, 1, 3_650),
    lowStockThreshold: integer(input.lowStockThreshold, base.lowStockThreshold, 0, 10_000_000),
    rateLimits: { checkoutIntentPerMinute: integer(limits.checkoutIntentPerMinute, base.rateLimits.checkoutIntentPerMinute, 1, 10_000), checkoutBurstPerMinute: integer(limits.checkoutBurstPerMinute, base.rateLimits.checkoutBurstPerMinute, 1, 10_000), checkoutMaxPer15Minutes: integer(limits.checkoutMaxPer15Minutes, base.rateLimits.checkoutMaxPer15Minutes, 1, 100_000) },
    pickup: { name: text(pickup.name, base.pickup.name), phone: text(pickup.phone, base.pickup.phone), province: text(pickup.province, base.pickup.province), city: text(pickup.city, base.pickup.city), area: text(pickup.area, base.pickup.area), address: text(pickup.address, base.pickup.address, 1_000) },
    policyLinks: { shipping: safeUrl(links.shipping, base.policyLinks.shipping), returns: safeUrl(links.returns, base.policyLinks.returns), terms: safeUrl(links.terms, base.policyLinks.terms), privacy: safeUrl(links.privacy, base.policyLinks.privacy), cookies: safeUrl(links.cookies, base.policyLinks.cookies), accessibility: safeUrl(links.accessibility, base.policyLinks.accessibility), warrantyPdf: safeUrl(links.warrantyPdf, base.policyLinks.warrantyPdf) },
  };
}

export async function getPlatformRuntimeSettings(supabase: SupabaseClient, organizationId: string, env: RuntimeEnv = process.env): Promise<PlatformRuntimeSettings> {
  const { data, error } = await supabase.from("platform_runtime_settings").select("payload").eq("organization_id", organizationId).maybeSingle();
  if (error) {
    if (!isMissingTableOrSchemaError(error)) throw new Error(error.message);
    return defaultPlatformRuntimeSettings(env);
  }
  return mergePlatformRuntimeSettings((data as { payload?: unknown } | null)?.payload, env);
}

export async function upsertPlatformRuntimeSettings(supabase: SupabaseClient, organizationId: string, payload: unknown, updatedBy: string): Promise<PlatformRuntimeSettings> {
  const merged = mergePlatformRuntimeSettings(payload);
  const { error } = await supabase.from("platform_runtime_settings").upsert({ organization_id: organizationId, payload: merged, updated_by: updatedBy }, { onConflict: "organization_id" });
  if (error) throw new Error(error.message);
  return merged;
}
