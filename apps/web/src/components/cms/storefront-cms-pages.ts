import { FILE_CMS_PAGES, fileCmsPagePreviewPath } from "@/lib/cms-file-content";

export type StorefrontCmsPage = {
  id: string;
  title: string;
  slug: string;
  previewPath?: string;
};

// Only customer-facing content surfaces belong in the page builder.
// Authentication, preferences, onboarding, and sitemap generation remain
// application concerns and are intentionally not CMS pages.
export const STOREFRONT_CMS_PAGES: StorefrontCmsPage[] = FILE_CMS_PAGES
  .filter((page) => page.slug !== "")
  .map((page) => ({
    id: `storefront:${page.slug}`,
    title: page.title,
    slug: page.slug,
    previewPath: fileCmsPagePreviewPath(page.slug) ?? undefined,
  }));

const STOREFRONT_PREVIEW_PATHS = new Map(
  STOREFRONT_CMS_PAGES.map((page) => [page.slug, page.previewPath ?? `/${page.slug}`]),
);

export function storefrontPreviewPath(slug: string): string | null {
  const normalized = slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  return STOREFRONT_PREVIEW_PATHS.get(normalized) ?? null;
}
