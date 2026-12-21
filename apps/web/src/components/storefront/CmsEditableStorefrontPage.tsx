import type { ReactNode } from "react";
import { loadCmsPagePublic } from "@universal-music-store/platform-data";
import { sanitizeCmsHtml } from "@universal-music-store/validation";
import { CmsBlocksRenderer } from "@/components/CmsBlocksRenderer";
import { getFileCmsPage, getFileCmsPageBlocks } from "@/lib/cms-file-content";
import { CmsPageDomOverrides } from "./CmsPageDomOverrides";

const PAGE_DOM_BLOCK_ID = "__cms-page-dom__";

/**
 * Lets a managed storefront route opt into CMS content without removing its
 * hand-authored fallback. An empty draft therefore never creates a blank live
 * page, while a published body or block tree takes precedence immediately.
 */
export async function CmsEditableStorefrontPage({
  slug,
  mode = "replace",
  children,
}: {
  slug: string;
  mode?: "replace" | "prepend";
  children: ReactNode;
}) {
  const filePage = getFileCmsPage(slug);
  const fileBlocks = filePage ? getFileCmsPageBlocks(slug) : [];
  const hasFileContent = filePage?.renderer === "blocks"
    && Boolean(filePage.body?.trim() || fileBlocks.length);

  if (hasFileContent && filePage) {
    return (
      <main
        className="storefront-page-shell max-w-3xl"
        data-cms-page-slug={filePage.slug || slug}
        data-cms-page-renderer="blocks"
        data-cms-content-source="file"
      >
        <h1 className="font-headline text-3xl font-bold text-primary sm:text-4xl">
          {filePage.title || slug}
        </h1>
        {filePage.body?.trim() ? (
          // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- file content is sanitized before rendering.
          <div
            className="mt-8 space-y-6 font-body text-sm leading-relaxed text-on-surface-variant"
            dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(filePage.body) }}
          />
        ) : null}
        {await CmsBlocksRenderer({ blocks: fileBlocks })}
      </main>
    );
  }

  const page = await loadCmsPagePublic(slug, "en");
  const contentBlocks = page?.blocks.filter((block) => block.id !== PAGE_DOM_BLOCK_ID && block.type !== "cms_page_dom") ?? [];
  const domOverrides = page?.blocks.find((block) => block.id === PAGE_DOM_BLOCK_ID || block.type === "cms_page_dom")?.props.domOverrides;
  const hasDomOverrides = Boolean(domOverrides && typeof domOverrides === "object" && Object.keys(domOverrides).length);
  const hasCmsContent = Boolean(page && (page.body.trim() || contentBlocks.length));
  if (!page || (!hasCmsContent && !hasDomOverrides)) return children;
  if (!hasCmsContent && hasDomOverrides) {
    return (
      <>
        <CmsPageDomOverrides overrides={domOverrides as Record<string, Record<string, string>>} />
        {children}
      </>
    );
  }

  const cmsContent = (
    <main
      className="storefront-page-shell max-w-3xl"
      data-cms-page-slug={filePage?.slug ?? slug}
      data-cms-page-renderer={filePage?.renderer ?? "database"}
    >
      <h1 className="font-headline text-3xl font-bold text-primary sm:text-4xl">
        {page.title.trim() || filePage?.title || slug}
      </h1>
      {domOverrides && typeof domOverrides === "object" ? (
        <CmsPageDomOverrides overrides={domOverrides as Record<string, Record<string, string>>} />
      ) : null}
      {page.body.trim() ? (
        // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- CMS HTML is sanitized before rendering.
        <div
          className="mt-8 space-y-6 font-body text-sm leading-relaxed text-on-surface-variant"
          dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(page.body) }}
        />
      ) : null}
      {await CmsBlocksRenderer({ blocks: contentBlocks })}
    </main>
  );
  return mode === "prepend" ? (
    <>
      {cmsContent}
      {children}
    </>
  ) : cmsContent;
}
