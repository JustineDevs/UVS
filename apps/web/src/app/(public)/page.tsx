import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { cookies } from "next/headers";
import {
  DEFAULT_STOREFRONT_HOME_PAYLOAD,
  loadStorefrontHomeContentForPublic,
  storefrontSocialLinks,
} from "@universal-music-store/platform-data";
import Link from "next/link";
import { StorefrontCommerceAlert } from "@/components/StorefrontCommerceAlert";
import { HomeScrollExperience } from "@/components/home/HomeScrollExperience";
import { StorefrontHomePreviewBridge } from "@/components/StorefrontHomePreviewBridge";
import { CmsPreviewBootstrapBridge } from "@/components/CmsPreviewBootstrapBridge";
import { fetchFeaturedProducts } from "@/lib/catalog-fetch";
import {
  fetchHomepageSocialProof,
} from "@/lib/homepage-social-proof";
import {
  buildJsonLdOrganization,
  buildJsonLdWebSite,
  buildPageMetadata,
  serializeJsonLd,
  SEO_KEYWORDS,
  SITE_NAME,
} from "@/lib/seo";
import { getCachedPublicSiteMetadata } from "@/lib/public-site-metadata";
import { CMS_PREVIEW_SESSION_COOKIE, cmsPreviewOrganizationId, readCmsPreviewSession } from "@/lib/cms-preview-session";

const getCachedPublicHomeContent = unstable_cache(
  loadStorefrontHomeContentForPublic,
  ["storefront-home-content"],
  { revalidate: 60, tags: ["storefront:home"] },
);

// The hero and catalog are the critical path. Auxiliary social/metadata reads
// must never turn a storefront request into a multi-second waterfall.
const HOME_CONTENT_DEADLINE_MS = 3000;
const HOME_AUXILIARY_READ_DEADLINE_MS = 100;

function loadHomeContentWithinDeadline() {
  return Promise.race([
    getCachedPublicHomeContent(),
    new Promise<typeof DEFAULT_STOREFRONT_HOME_PAYLOAD>((resolve) =>
      setTimeout(() => resolve(DEFAULT_STOREFRONT_HOME_PAYLOAD), HOME_CONTENT_DEADLINE_MS),
    ),
  ]);
}

function loadHomepageAuxiliaryReadWithinDeadline<T>(read: Promise<T>, fallback: T) {
  return Promise.race([
    read,
    new Promise<T>((resolve) =>
      setTimeout(() => resolve(fallback), HOME_AUXILIARY_READ_DEADLINE_MS),
    ),
  ]);
}

function loadFeaturedProductsWithinDeadline() {
  return Promise.race([
    // The published Worker projection is the storefront read source. Avoid
    // forcing a live provider image refresh on the homepage critical path;
    // that provider call can be slow even when the catalog database is healthy.
    fetchFeaturedProducts(4),
    new Promise<Awaited<ReturnType<typeof fetchFeaturedProducts>>>((resolve) =>
      setTimeout(
        () => resolve({ kind: "service_error", message: "Catalog request timed out" }),
        HOME_CONTENT_DEADLINE_MS,
      ),
    ),
  ]);
}

const publicHomeMetadata = buildPageMetadata({
  title: "Music store Philippines",
  description: "Browse Universal Music Store for guitars, bass, drums, keyboards, and accessories in the Philippines.",
  path: "/",
  keywords: [...SEO_KEYWORDS.home],
});

type HomeSearchParams = { adminPreview?: string | string[] };

function requestedAdminPreviewValue(value: HomeSearchParams["adminPreview"]): boolean {
  return value === "1" || (Array.isArray(value) && value.includes("1"));
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}): Promise<Metadata> {
  const { adminPreview } = await searchParams;
  return requestedAdminPreviewValue(adminPreview)
    ? { ...publicHomeMetadata, robots: { index: false, follow: false } }
    : publicHomeMetadata;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}) {
  const adminPreview = (await searchParams).adminPreview;
  const requestedAdminPreview = requestedAdminPreviewValue(adminPreview);
  const previewSession = readCmsPreviewSession(
    (await cookies()).get(CMS_PREVIEW_SESSION_COOKIE)?.value,
    "/",
  );
  const previewOrganizationId = cmsPreviewOrganizationId();
  const isAdminPreview = Boolean(
    requestedAdminPreview &&
    previewSession?.kind === "page" &&
    previewSession.token === "home" &&
    (!previewOrganizationId || previewSession.organizationId === previewOrganizationId),
  );
  if (requestedAdminPreview && !isAdminPreview) return <CmsPreviewBootstrapBridge slug="/" kind="page" />;
  const [featured, home] = await Promise.all([
    loadFeaturedProductsWithinDeadline(),
    loadHomeContentWithinDeadline(),
  ]);
  if (featured.kind !== "ok" && !isAdminPreview) {
    return (
      <main className="storefront-page-shell max-w-[1600px] pb-12">
        <div className="mx-auto max-w-2xl space-y-6 pt-8">
          <div>
            <h1 className="font-headline text-3xl font-extrabold text-primary">
              {SITE_NAME}
            </h1>
            <p className="mt-2 text-on-surface-variant">
              The storefront is not loading products right now. When the catalog
              is available, you can browse, order, and track shipments.{" "}
              <Link
                href="/privacy"
                className="font-medium text-primary underline underline-offset-4"
              >
                Privacy policy
              </Link>
            </p>
          </div>
          <StorefrontCommerceAlert failure={featured} />
        </div>
      </main>
    );
  }

  const [reviewSummary, publicMeta] = await Promise.all([
    loadHomepageAuxiliaryReadWithinDeadline(fetchHomepageSocialProof(), { average: 0, count: 0 }),
    loadHomepageAuxiliaryReadWithinDeadline(
      getCachedPublicSiteMetadata().catch(() => null),
      null,
    ),
  ]);
  const customerCount = 0;
  const orgJsonLd = buildJsonLdOrganization({
    sameAs: publicMeta ? storefrontSocialLinks(publicMeta).map((link) => link.href) : [],
    contactEmail: publicMeta?.supportEmail ?? null,
    contactPhone: publicMeta?.supportPhone ?? null,
  });
  const webJsonLd = buildJsonLdWebSite();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(webJsonLd) }}
      />
      <main className="storefront-page-shell max-w-[1600px] pb-12">
        {isAdminPreview ? (
          <StorefrontHomePreviewBridge
            products={featured.kind === "ok" ? featured.products : []}
            home={home}
            socialProof={{ customerCount, reviewSummary }}
          />
        ) : (
          <HomeScrollExperience
            products={featured.kind === "ok" ? featured.products : []}
            home={home}
            socialProof={{ customerCount, reviewSummary }}
            visualBlocks={home.visualBlocks ?? []}
          />
        )}
      </main>
    </>
  );
}
