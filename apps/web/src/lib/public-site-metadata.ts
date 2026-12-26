import { loadStorefrontPublicMetadataResolvedForPublic } from "@universal-music-store/platform-data";
import { cache } from "react";

/**
 * One resolved snapshot per request (CMS first, then NEXT_PUBLIC_* env).
 * Deduplicates when layout and pages both need contact/social data.
 */
export const getCachedPublicSiteMetadata = cache(loadStorefrontPublicMetadataResolvedForPublic);

/**
 * Build a telephone URL only from a bounded phone-number character set.
 * Metadata is CMS-controlled input, so it must not be interpolated into a
 * navigable URL after only whitespace removal.
 */
export function supportPhoneHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/[\s().-]/g, "");
  if (!/^\+?[0-9]{8,15}$/.test(normalized)) return null;
  return `tel:${normalized}`;
}

/** Accept only parsed HTTPS Facebook URLs from CMS social metadata. */
export function facebookHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (host !== "facebook.com" && host !== "www.facebook.com") return null;
    return url.href;
  } catch {
    return null;
  }
}
