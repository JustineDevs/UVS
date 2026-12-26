import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getCmsPageBreadcrumbTrail,
  loadCmsPagePublic,
  loadCmsSitemapEntries,
} from "@universal-music-store/platform-data";
import { sanitizeCmsHtml } from "@universal-music-store/validation";
import { CmsBlocksRenderer } from "@/components/CmsBlocksRenderer";
import { canonicalUrl, serializeJsonLd } from "@/lib/seo";
import { createStorefrontPublishableSupabase } from "@/lib/storefront-supabase";

type Props = {
  params: Promise<{ slug: string }>;
};

export const revalidate = 60;

const getCmsPagePublic = cache(loadCmsPagePublic);

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  try {
    const { pages } = await loadCmsSitemapEntries();
    return pages.map(({ slug }) => ({ slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const locale = "en";
  const page = await getCmsPagePublic(slug, locale);
  if (!page) {
    return { title: "Page" };
  }
  const title = page.meta_title?.trim() || page.title || slug;
  const description = page.meta_description?.trim() || undefined;
  const canonical = page.canonical_url?.trim() || canonicalUrl(`/p/${slug}`);
  const base: Metadata = {
    title,
    description,
    alternates: { canonical },
    openGraph: page.og_image_url
      ? {
          images: [{ url: page.og_image_url, alt: title }],
        }
      : undefined,
  };
  return base;
}

export default async function CmsDynamicPage({ params }: Props) {
  const { slug } = await params;
  const locale = "en";
  const sb = createStorefrontPublishableSupabase();
  const organizationId = process.env.CMS_ORGANIZATION_ID?.trim() || process.env.DEFAULT_ORGANIZATION_ID?.trim() || undefined;
  const [page, crumbs] = await Promise.all([
    getCmsPagePublic(slug, locale),
    sb
      ? getCmsPageBreadcrumbTrail(sb, slug, locale, 8, organizationId)
      : Promise.resolve([] as { label: string; href: string }[]),
  ]);
  if (!page) notFound();

  const jsonLd = page.json_ld;
  return (
    <main className="storefront-page-shell max-w-3xl">
      {jsonLd != null ? (
        // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd.
        <script
          type="application/ld+json"
          /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      {crumbs.length > 1 ? (
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-on-surface-variant">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {crumbs.map((c, i) => (
              <li key={`${c.href}-${c.label}`} className="flex items-center gap-2">
                {i > 0 ? (
                  <span aria-hidden className="text-on-surface-variant/40">
                    /
                  </span>
                ) : null}
                {i === crumbs.length - 1 ? (
                  <span className="font-medium text-on-surface">{c.label}</span>
                ) : (
                  <Link href={c.href} className="underline hover:text-primary">
                    {c.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <h1 className="font-headline text-3xl font-bold text-primary sm:text-4xl">
        {page.title}
      </h1>
      {page.body.trim() ? (
        // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- CMS HTML is sanitized before rendering.
        <div
          className="mt-8 space-y-6 font-body text-sm leading-relaxed text-on-surface-variant"
          /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- CMS HTML is sanitized before rendering. */
          dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(page.body) }}
        />
      ) : null}
      {await CmsBlocksRenderer({ blocks: page.blocks })}
    </main>
  );
}
