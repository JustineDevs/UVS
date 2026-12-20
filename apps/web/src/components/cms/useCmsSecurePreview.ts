"use client";

import { useEffect, useState } from "react";
import { DEFAULT_PUBLIC_SITE_ORIGIN } from "@/lib/platform";
import { storefrontPreviewPath } from "./storefront-cms-pages";

export type CmsSecurePreview = {
  url: string;
  bootstrap: string;
};

type UseCmsSecurePreviewOptions = {
  pageId: string | null;
  slug: string;
  locale: string;
  previewToken: string | null;
  onError: (_message: string) => void;
};

export function cmsPreviewOrigin(): string {
  if (
    typeof window !== "undefined" &&
    /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname)
  ) {
    return window.location.origin;
  }
  const raw =
    process.env.NEXT_PUBLIC_CMS_PREVIEW_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim() ||
    process.env.PUBLIC_STOREFRONT_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    DEFAULT_PUBLIC_SITE_ORIGIN;
  return raw.replace(/\/$/, "");
}

export function useCmsSecurePreview({
  pageId,
  slug: rawSlug,
  locale,
  previewToken,
  onError,
}: UseCmsSecurePreviewOptions): CmsSecurePreview | null {
  const [securePreview, setSecurePreview] = useState<CmsSecurePreview | null>(
    null,
  );

  useEffect(() => {
    if (!pageId && !rawSlug) {
      setSecurePreview(null);
      return;
    }

    const slug = rawSlug.trim().replace(/^\/+/, "").replace(/^p\//, "");
    const isHomepage = slug.toLowerCase() === "home" || slug === "";
    const storefrontPath = isHomepage ? null : storefrontPreviewPath(slug);
    if (storefrontPath) {
      setSecurePreview({ url: `${cmsPreviewOrigin()}${storefrontPath}`, bootstrap: "" });
      return;
    }
    if (!isHomepage && !previewToken) {
      setSecurePreview(null);
      return;
    }

    const controller = new AbortController();
    setSecurePreview(null);
    void fetch("/api/cms/preview/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: isHomepage ? "/" : slug,
        locale,
        token: isHomepage ? "home" : previewToken,
      }),
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Unable to create a secure preview session.");
        }
        return response.json() as Promise<{ bootstrap?: string }>;
      })
      .then((data) => {
        if (!controller.signal.aborted && data.bootstrap) {
          setSecurePreview({
            url: isHomepage
              ? `${cmsPreviewOrigin()}/?adminPreview=1`
              : `${cmsPreviewOrigin()}/preview/p/${slug}`,
            bootstrap: data.bootstrap,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          onError("Unable to create a secure preview session.");
        }
      });

    return () => controller.abort();
  }, [locale, onError, pageId, previewToken, rawSlug]);

  return securePreview;
}
