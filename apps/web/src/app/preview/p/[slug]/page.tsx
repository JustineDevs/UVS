import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { cache } from "react";
import { notFound } from "next/navigation";
import {
  getCmsPageAncestorTrail,
  loadCmsPagePreviewPublic,
} from "@universal-music-store/platform-data";
import { sanitizeCmsHtml } from "@universal-music-store/validation";
import { CmsBlocksRenderer } from "@/components/CmsBlocksRenderer";
import { canonicalUrl, serializeJsonLd } from "@/lib/seo";
import { createStorefrontPublishableSupabase } from "@/lib/storefront-supabase";
import { CMS_PREVIEW_SESSION_COOKIE, cmsPreviewOrganizationId, readCmsPreviewSession } from "@/lib/cms-preview-session";
import { CmsPreviewBootstrapBridge } from "@/components/CmsPreviewBootstrapBridge";

type Props = {
  params: Promise<{ slug: string }>;
};

async function previewSession(slug: string) {
  const organizationId = cmsPreviewOrganizationId();
  const session = readCmsPreviewSession((await cookies()).get(CMS_PREVIEW_SESSION_COOKIE)?.value, slug);
  if (!session || session.kind !== "page" || (organizationId && session.organizationId !== organizationId)) return undefined;
  return session;
}

// Metadata and the page body are rendered in the same request. Keep the
// preview session and draft read request-scoped so a preview navigation does
// not repeat the same cookie and CMS lookups.
const getPreviewSession = cache(previewSession);
const getCmsPagePreview = cache(loadCmsPagePreviewPublic);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const session = await getPreviewSession(slug);
  const page = session ? await getCmsPagePreview(slug, session.token, session.locale) : null;
  if (!page) return { title: "Preview", robots: { index: false, follow: false } };
  return {
    title: page.meta_title?.trim() || page.title || slug,
    description: page.meta_description?.trim() || undefined,
    alternates: { canonical: canonicalUrl(`/p/${slug}`) },
    robots: { index: false, follow: false },
  };
}

export default async function CmsPreviewPage({ params }: Props) {
  const { slug } = await params;
  const session = await getPreviewSession(slug);
  if (!session) return <CmsPreviewBootstrapBridge slug={slug} kind="page" />;
  const page = await getCmsPagePreview(slug, session.token, session.locale);
  if (!page) notFound();

  const sb = createStorefrontPublishableSupabase();
  const organizationId = cmsPreviewOrganizationId() || undefined;
  const crumbs = sb
    ? await getCmsPageAncestorTrail(sb, page.parent_slug, session.locale, 8, organizationId)
    : [];
  const label = page.breadcrumb_label?.trim() || page.title?.trim() || page.slug;
  const breadcrumbItems = [...crumbs, { label, href: `/p/${page.slug}` }];
  return (
    <main className="storefront-page-shell max-w-3xl">
      {page.json_ld != null ? (
        // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd.
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(page.json_ld) }} />
      ) : null}
      <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        Preview mode. This draft is not visible to shoppers.
      </div>
      {breadcrumbItems.length > 1 ? (
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-on-surface-variant">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {breadcrumbItems.map((item, index) => (
              <li key={`${item.href}-${item.label}`} className="flex items-center gap-2">
                {index > 0 ? <span aria-hidden className="text-on-surface-variant/40">/</span> : null}
                {index === breadcrumbItems.length - 1 ? <span className="font-medium text-on-surface">{item.label}</span> : <Link href={item.href} className="underline hover:text-primary">{item.label}</Link>}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <h1 className="font-headline text-3xl font-bold text-primary sm:text-4xl">{page.title}</h1>
      {page.body.trim() ? (
        // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- CMS HTML is sanitized before rendering.
        <div className="mt-8 space-y-6 font-body text-sm leading-relaxed text-on-surface-variant" dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(page.body) }} />
      ) : null}
      {await CmsBlocksRenderer({ blocks: page.blocks })}
    </main>
  );
}
