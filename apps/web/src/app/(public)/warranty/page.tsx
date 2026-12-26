import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { getCachedPublicSiteMetadata } from "@/lib/public-site-metadata";
import {
  StorefrontCard,
  StorefrontPageFrame,
  StorefrontPageHeader,
  StorefrontPolicySection,
} from "@/components/storefront/StorefrontPagePrimitives";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Warranty",
  description:
    "Product warranty and protection information for Universal Music Store.",
  path: "/warranty",
  keywords: [...SEO_KEYWORDS.policies],
});

export default async function WarrantyPage() {
  const metadata = await getCachedPublicSiteMetadata();
  const pdfUrl = metadata.warrantyPdfUrl;
  return (
    <CmsEditableStorefrontPage slug="warranty">
      <StorefrontPageFrame width="narrow">
        <StorefrontPageHeader
          eyebrow="Product care"
          title="Warranty"
          description="A simple guide to coverage for instrument quality concerns after your purchase."
          aside={
            pdfUrl ? (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-outline-variant/30 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-surface-container-low"
              >
                Download details
              </a>
            ) : null
          }
        />
        <div className="mt-8 space-y-6 font-body leading-relaxed text-on-surface-variant">
        <StorefrontCard className="bg-surface-container-low p-5 sm:p-6">
          Keep your order confirmation and any included setup notes. Coverage
          can vary by product, and our team will explain the next step for your
          specific item.
        </StorefrontCard>
        <StorefrontPolicySection title="Manufacturing concerns">
          <p>
            If an instrument arrives with a clear manufacturing concern, such as
            damaged hardware, faulty electronics, a warped neck, or finish
            damage before first use, contact us with photos and your order
            number. We will confirm eligibility and next steps.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="What is not covered">
          <ul className="list-disc space-y-2 pl-5">
            <li>Normal wear, setup changes, or cosmetic aging after use.</li>
            <li>
              Damage caused by misuse, alterations, or repairs outside our team.
            </li>
            <li>
              Loss or damage after successful delivery to the order address.
            </li>
          </ul>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="How to request help">
          <p>
            Contact us through <Link href="/help#contact">Contact</Link> soon
            after you notice the issue. Include your order number, a short
            description, and clear photos. We aim to respond within a few
            business days.
          </p>
        </StorefrontPolicySection>
        <p className="flex flex-wrap gap-x-3 gap-y-1">
          <Link href="/returns" className="text-primary font-medium underline">
            Returns &amp; exchanges
          </Link>
          <Link href="/shipping" className="text-primary font-medium underline">
            Shipping
          </Link>
        </p>
        </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
