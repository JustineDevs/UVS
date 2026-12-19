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
  title: "Cookies",
  description:
    "Cookie notice explaining essential, functional, and analytics storage.",
  path: "/cookies",
  keywords: [...SEO_KEYWORDS.policies],
});

export default async function CookiesPage() {
  return (
    <CmsEditableStorefrontPage slug="cookies">
      <StorefrontPageFrame width="narrow">
      <StorefrontPageHeader
        title="Cookie notice"
        description="What the storefront stores in your browser and why."
      />
      <PolicyMeta policy="Cookie notice" />
      <div className="mt-8 space-y-7 font-body text-sm leading-relaxed text-on-surface-variant">
        <p>
          We use cookies and similar storage to operate this storefront
          securely, remember your session when you sign in, and keep your cart
          usable across pages.
        </p>
        <StorefrontPolicySection title="Essential">
          <p>
            Required for security, sign-in, and checkout flow continuity. These
            cannot be disabled without affecting core features.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Functional">
          <p>
            Preferences such as saved-item lists may be stored on your device so
            the storefront can remember your choices between visits.
          </p>
        </StorefrontPolicySection>
        <StorefrontPolicySection title="Analytics & marketing">
          <p>
            If we introduce additional measurement or advertising tools, we will
            explain them here and provide choices where required. Currently,
            only the essential and preference cookies described above are used.
          </p>
        </StorefrontPolicySection>
        <p>
          Questions? Read our <Link href="/privacy">Privacy policy</Link> or{" "}
          <Link href="/help#contact">contact us</Link>.
        </p>
      </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
