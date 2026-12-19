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
  title: "Privacy policy",
  description:
    "Universal Music Store privacy policy. How we collect, use, and protect your information.",
  path: "/privacy",
  keywords: [...SEO_KEYWORDS.policies],
});

export default async function PrivacyPage() {
  return (
    <CmsEditableStorefrontPage slug="privacy">
      <StorefrontPageFrame width="narrow">
      <StorefrontPageHeader
        title="Privacy policy"
        description="How Universal Music Store collects, uses, and protects your information."
      />
      <PolicyMeta policy="Privacy policy" />
      <div className="mt-8 space-y-7 font-body text-sm leading-relaxed text-on-surface-variant">
        <StorefrontPolicySection title="Who we are">
          <p>
            This policy describes how <strong>Universal Music Store</strong>{" "}
            (&quot;we&quot;) collects, uses, and protects personal information
            when you use our website and services. We handle information
            responsibly and respect applicable privacy requirements.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="What we collect">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Account &amp; contact:</strong> name and email when you
              choose to sign in.
            </li>
            <li>
              <strong>Orders:</strong> shipping address, line items, and
              cash-on-delivery order status.
            </li>
            <li>
              <strong>Device and usage information:</strong> limited details
              needed to keep the storefront secure and improve your shopping
              experience.
            </li>
          </ul>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Why we use data">
          <p>
            To fulfill orders, keep your account working, improve your shopping
            experience, meet our obligations, and communicate about your
            purchases. We do not sell your personal information.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Sharing">
          <p>
            We share only the information needed to process your order, arrange
            delivery, provide support, or meet our obligations. Service partners
            are expected to protect that information.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Retention">
          <p>
            We keep order and accounting records as long as required for tax,
            disputes, and legitimate business needs. Marketing preferences can
            be adjusted when we offer subscribed communications.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Your rights">
          <p>
            You may request access, correction, or deletion where applicable.
            Contact us through <Link href="/help#contact">Contact</Link> with
            the subject line “Privacy request” and enough detail to verify your
            identity.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Cookies">
          <p>
            See the <Link href="/cookies">Cookies</Link> page for categories we
            use and your choices.
          </p>
        </StorefrontPolicySection>
      </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
