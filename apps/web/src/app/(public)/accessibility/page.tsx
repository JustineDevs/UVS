import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { PolicyMeta } from "@/lib/policy-content";
import {
  StorefrontPageFrame,
  StorefrontPageHeader,
  StorefrontPolicySection,
} from "@/components/storefront/StorefrontPagePrimitives";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Accessibility",
  description:
    "Accessibility statement, known limitations, and support contact for barriers.",
  path: "/accessibility",
  keywords: [...SEO_KEYWORDS.policies],
});

export default async function AccessibilityPage() {
  return (
    <CmsEditableStorefrontPage slug="accessibility">
      <StorefrontPageFrame width="narrow">
      <StorefrontPageHeader
        title="Accessibility statement"
        description="Our commitment to making shopping clear, comfortable, and usable for everyone."
      />
      <PolicyMeta policy="Accessibility statement" />
      <div className="mt-8 space-y-7 font-body text-sm leading-relaxed text-on-surface-variant">
        <p>
          We aim to make <strong>Universal Music Store</strong> (and related
          storefront pages) easy to perceive, use, and understand for people
          with disabilities. We continue to improve the experience across
          shopping, product, checkout, and account pages.
        </p>
        <StorefrontPolicySection title="What we do today">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Clear headings, labels, and page structure across the main
              shopping and account journeys.
            </li>
            <li>Visible focus states on interactive elements.</li>
            <li>
              Responsive layouts that adapt from phones to wide desktop screens.
            </li>
            <li>
              Support for reduced-motion preferences when your device requests
              them.
            </li>
          </ul>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Known limitations">
          <p>
            Some parts of the experience may depend on services outside our
            direct control. If something is difficult to use, contact us and we
            will look for a practical alternative.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Feedback">
          <p>
            If you encounter a barrier, email us via{" "}
            <Link href="/help#contact">Contact</Link> with the page URL, device,
            and assistive technology you use. We aim to acknowledge
            accessibility feedback within 5 business days.
          </p>
        </StorefrontPolicySection>
      </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
