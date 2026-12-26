import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isMissingTableOrSchemaError } from "./supabase-errors.js";

/** Contact and social links shown on the storefront (footer, contact page). */
export type StorefrontPublicMetadataPayload = {
  storeName: string;
  instagramUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
  xUrl: string;
  linkedinUrl: string;
  whatsappUrl: string;
  messengerUrl: string;
  supportEmail: string;
  supportPhone: string;
  shippingPolicyUrl: string;
  returnsPolicyUrl: string;
  termsUrl: string;
  privacyUrl: string;
  cookiesUrl: string;
  accessibilityUrl: string;
  warrantyPdfUrl: string;
};

export const EMPTY_STOREFRONT_PUBLIC_METADATA: StorefrontPublicMetadataPayload = {
  storeName: "",
  instagramUrl: "",
  facebookUrl: "",
  tiktokUrl: "",
  youtubeUrl: "",
  xUrl: "",
  linkedinUrl: "",
  whatsappUrl: "",
  messengerUrl: "",
  supportEmail: "",
  supportPhone: "",
  shippingPolicyUrl: "",
  returnsPolicyUrl: "",
  termsUrl: "",
  privacyUrl: "",
  cookiesUrl: "",
  accessibilityUrl: "",
  warrantyPdfUrl: "",
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function pickStr(r: Record<string, unknown>, key: string): string {
  const v = r[key];
  return typeof v === "string" ? v : "";
}

export function mergeStorefrontPublicMetadataPayload(
  partial: unknown,
): StorefrontPublicMetadataPayload {
  const d = EMPTY_STOREFRONT_PUBLIC_METADATA;
  if (!isRecord(partial)) return { ...d };
  return {
    storeName: pickStr(partial, "storeName").trim(),
    instagramUrl: pickStr(partial, "instagramUrl").trim(),
    facebookUrl: pickStr(partial, "facebookUrl").trim(),
    tiktokUrl: pickStr(partial, "tiktokUrl").trim(),
    youtubeUrl: pickStr(partial, "youtubeUrl").trim(),
    xUrl: pickStr(partial, "xUrl").trim(),
    linkedinUrl: pickStr(partial, "linkedinUrl").trim(),
    whatsappUrl: pickStr(partial, "whatsappUrl").trim(),
    messengerUrl: pickStr(partial, "messengerUrl").trim(),
    supportEmail: pickStr(partial, "supportEmail").trim(),
    supportPhone: pickStr(partial, "supportPhone").trim(),
    shippingPolicyUrl: pickStr(partial, "shippingPolicyUrl").trim(),
    returnsPolicyUrl: pickStr(partial, "returnsPolicyUrl").trim(),
    termsUrl: pickStr(partial, "termsUrl").trim(),
    privacyUrl: pickStr(partial, "privacyUrl").trim(),
    cookiesUrl: pickStr(partial, "cookiesUrl").trim(),
    accessibilityUrl: pickStr(partial, "accessibilityUrl").trim(),
    warrantyPdfUrl: pickStr(partial, "warrantyPdfUrl").trim(),
  };
}

const ROW_ID = "default";
const STOREFRONT_METADATA_CACHE_REVALIDATE_SECONDS = 30;
const unavailableLocalWorkerUrls = new Set<string>();

type NextWorkerRequestInit = RequestInit & {
  next?: { revalidate?: number; tags?: string[] };
};

function isLocalWorkerUrl(workerUrl: string): boolean {
  try {
    const hostname = new URL(workerUrl).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

function isConnectionRefused(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; cause?: unknown };
  return candidate.code === "ECONNREFUSED" || isConnectionRefused(candidate.cause);
}

export async function getStorefrontPublicMetadata(
  supabase: SupabaseClient,
): Promise<StorefrontPublicMetadataPayload> {
  const { data, error } = await supabase
    .from("storefront_public_metadata")
    .select("payload")
    .eq("id", ROW_ID)
    .maybeSingle();

  if (error) {
    if (!isMissingTableOrSchemaError(error)) {
      console.error("[storefront-public-metadata] get", error.message);
    }
    return mergeStorefrontPublicMetadataPayload(null);
  }

  const payload = (data as { payload?: unknown } | null)?.payload;
  return mergeStorefrontPublicMetadataPayload(payload ?? {});
}

export async function upsertStorefrontPublicMetadata(
  supabase: SupabaseClient,
  payload: StorefrontPublicMetadataPayload,
): Promise<void> {
  const merged = mergeStorefrontPublicMetadataPayload(payload);
  const { error } = await supabase.from("storefront_public_metadata").upsert(
    {
      id: ROW_ID,
      payload: merged as unknown as Record<string, unknown>,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) throw new Error(error.message);
}

/**
 * Storefront profile and social links are owned by the CMS/database.
 */
export function resolveStorefrontPublicMetadataWithEnv(
  cms: StorefrontPublicMetadataPayload,
): StorefrontPublicMetadataPayload {
  const env = (key: string) => process.env[key]?.trim() ?? "";
  return {
    storeName: cms.storeName || env("STORE_NAME"),
    instagramUrl: cms.instagramUrl,
    facebookUrl: cms.facebookUrl,
    tiktokUrl: cms.tiktokUrl,
    youtubeUrl: cms.youtubeUrl,
    xUrl: cms.xUrl,
    linkedinUrl: cms.linkedinUrl,
    whatsappUrl: cms.whatsappUrl,
    messengerUrl: cms.messengerUrl,
    supportEmail: cms.supportEmail || env("NEXT_PUBLIC_SUPPORT_EMAIL"),
    supportPhone: cms.supportPhone || env("NEXT_PUBLIC_SUPPORT_PHONE"),
    shippingPolicyUrl: cms.shippingPolicyUrl || env("NEXT_PUBLIC_SHIPPING_POLICY_URL") || "/shipping",
    returnsPolicyUrl: cms.returnsPolicyUrl || env("NEXT_PUBLIC_RETURNS_POLICY_URL") || "/returns",
    termsUrl: cms.termsUrl || env("NEXT_PUBLIC_TERMS_URL") || "/terms",
    privacyUrl: cms.privacyUrl || env("NEXT_PUBLIC_PRIVACY_URL") || "/privacy",
    cookiesUrl: cms.cookiesUrl || env("NEXT_PUBLIC_COOKIES_URL") || "/cookies",
    accessibilityUrl: cms.accessibilityUrl || env("NEXT_PUBLIC_ACCESSIBILITY_URL") || "/accessibility",
    warrantyPdfUrl: cms.warrantyPdfUrl || env("NEXT_PUBLIC_WARRANTY_PDF_URL"),
  };
}

export type StorefrontSocialLink = { label: string; href: string };

export function storefrontSocialLinks(
  metadata: StorefrontPublicMetadataPayload,
): StorefrontSocialLink[] {
  const normalize = (label: string, raw: string): string => {
    const href = raw.trim();
    if (!href || href.startsWith("http://") || href.startsWith("https://")) return href;
    const handles: Record<string, string> = {
      Instagram: "https://instagram.com/",
      Facebook: "https://facebook.com/",
      TikTok: "https://tiktok.com/@",
      YouTube: "https://youtube.com/@",
      X: "https://x.com/",
      LinkedIn: "https://linkedin.com/company/",
      Messenger: "https://m.me/",
    };
    return `${handles[label] ?? ""}${href.replace(/^@/, "").replace(/^\/+/, "")}`;
  };
  return [
    ["Instagram", metadata.instagramUrl],
    ["Facebook", metadata.facebookUrl],
    ["TikTok", metadata.tiktokUrl],
    ["YouTube", metadata.youtubeUrl],
    ["X", metadata.xUrl],
    ["LinkedIn", metadata.linkedinUrl],
    ["WhatsApp", metadata.whatsappUrl],
    ["Messenger", metadata.messengerUrl],
  ]
    .filter(([, href]) => Boolean(href.trim()))
    .map(([label, href]) => ({ label, href: normalize(label, href) }));
}

export async function loadStorefrontPublicMetadataForPublic(): Promise<StorefrontPublicMetadataPayload> {
  const workerUrl = process.env.API_URL?.trim().replace(/\/$/, "");
  if (workerUrl) {
    if (unavailableLocalWorkerUrls.has(workerUrl)) {
      return mergeStorefrontPublicMetadataPayload(null);
    }
    try {
      const requestInit: NextWorkerRequestInit = {
        headers: { Accept: "application/json" },
        next: {
          revalidate: STOREFRONT_METADATA_CACHE_REVALIDATE_SECONDS,
          tags: ["storefront:metadata"],
        },
      };
      const response = await fetch(`${workerUrl}/storefront/public-metadata`, requestInit);
      if (!response.ok) throw new Error(`worker_metadata_${response.status}`);
      const body = (await response.json()) as { metadata?: unknown };
      return mergeStorefrontPublicMetadataPayload(body.metadata);
    } catch (e) {
      if (isLocalWorkerUrl(workerUrl) && isConnectionRefused(e)) {
        unavailableLocalWorkerUrls.add(workerUrl);
      } else {
        console.warn("[storefront-public-metadata] Worker read failed", e);
      }
      return mergeStorefrontPublicMetadataPayload(null);
    }
  }
  const url = process.env.SUPABASE_URL?.trim();
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey) {
    return mergeStorefrontPublicMetadataPayload(null);
  }
  try {
    const sb = createClient(url, publishableKey);
    return await getStorefrontPublicMetadata(sb);
  } catch (e) {
    console.warn("[storefront-public-metadata] loadStorefrontPublicMetadataForPublic", e);
    return mergeStorefrontPublicMetadataPayload(null);
  }
}

export async function loadStorefrontPublicMetadataResolvedForPublic(): Promise<StorefrontPublicMetadataPayload> {
  const cms = await loadStorefrontPublicMetadataForPublic();
  return resolveStorefrontPublicMetadataWithEnv(cms);
}
