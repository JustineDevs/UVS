import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { loadCmsBlogPostPublic, loadCmsSitemapEntries } from "@universal-music-store/platform-data";
import { sanitizeCmsHtml } from "@universal-music-store/validation";
import {
  buildJsonLdArticle,
  buildJsonLdBreadcrumb,
  buildPageMetadata,
  serializeJsonLd,
  SEO_KEYWORDS,
} from "@/lib/seo";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

// Metadata and the article body share the same request. Coalesce the CMS
// lookup so one blog navigation does not fetch the identical post twice.
const getCmsBlogPostPublic = cache(loadCmsBlogPostPublic);

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  try {
    const { posts } = await loadCmsSitemapEntries();
    return posts.map(({ slug }) => ({ slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getCmsBlogPostPublic(slug, "en");
  if (!post) return { title: "Post" };
  const title = post.meta_title?.trim() || post.title;
  return buildPageMetadata({
    title,
    description: post.meta_description?.trim() || post.excerpt || undefined,
    path: `/blog/${slug}`,
    keywords: [...SEO_KEYWORDS.blog, ...(post.author_name ? [post.author_name] : [])],
    openGraphType: "article",
    image: post.cover_image_url ?? undefined,
    imageAlt: post.title,
  });
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getCmsBlogPostPublic(slug, "en");
  if (!post) notFound();

  const jsonLd =
    post.json_ld ??
    buildJsonLdArticle({
      headline: post.title,
      description: post.meta_description?.trim() || post.excerpt || undefined,
      path: `/blog/${slug}`,
      datePublished: post.published_at ?? post.created_at,
      dateModified: post.updated_at,
      authors: post.author_name ? [{ name: post.author_name }] : [],
      image: post.cover_image_url ?? undefined,
    });
  const breadcrumbJsonLd = buildJsonLdBreadcrumb([
    { name: "Home", href: "/" },
    { name: "Journal", href: "/blog" },
    { name: post.title, href: `/blog/${slug}` },
  ]);

  return (
    <article className="storefront-page-shell max-w-3xl">
      {/* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */}
      <script
        type="application/ld+json"
        /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      {/* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */}
      <script
        type="application/ld+json"
        /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- JSON-LD is escaped by serializeJsonLd. */
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1 text-xs text-on-surface-variant">
        <Link href="/" className="hover:text-primary">Home</Link>
        <span aria-hidden="true" className="select-none">/</span>
        <Link href="/blog" className="hover:text-primary">Journal</Link>
        <span aria-hidden="true" className="select-none">/</span>
        <span className="text-primary font-medium" aria-current="page">{post.title}</span>
      </nav>
      <header>
        <h1 className="font-headline text-3xl font-bold text-primary sm:text-4xl">{post.title}</h1>
        {post.author_name ? (
          <p className="mt-2 text-sm text-on-surface-variant">By {post.author_name}</p>
        ) : null}
      </header>
      {post.cover_image_url ? (
        <div className="relative mt-8 aspect-video w-full overflow-hidden rounded-xl bg-surface-container-low">
          <Image
            src={post.cover_image_url}
            alt={post.title ? `${post.title} cover` : "Blog cover"}
            fill
            sizes="(max-width: 768px) 100vw, 48rem"
            className="object-cover"
            priority
            unoptimized={shouldUnoptimizeImage(post.cover_image_url)}
          />
        </div>
      ) : null}
      {/* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- CMS HTML is sanitized before rendering. */}
      <div
        className="mt-10 space-y-6 font-body text-sm leading-relaxed text-on-surface-variant"
        /* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml -- CMS HTML is sanitized before rendering. */
        dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(post.body) }}
      />
    </article>
  );
}
