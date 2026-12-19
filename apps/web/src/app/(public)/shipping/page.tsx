import Link from "next/link";
import type { Metadata } from "next";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { PolicyMeta } from "@/lib/policy-content";
import {
  StorefrontPageFrame,
  StorefrontPageHeader,
} from "@/components/storefront/StorefrontPagePrimitives";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Shipping",
  description:
    "Shipping timelines, carriers, and delivery notes for Philippines orders.",
  path: "/shipping",
  keywords: [...SEO_KEYWORDS.policies],
});

export default async function ShippingPage() {
  return (
    <CmsEditableStorefrontPage slug="shipping">
      <StorefrontPageFrame
        width="narrow"
        className="font-body leading-relaxed text-on-surface-variant"
      >
        <StorefrontPageHeader
          title="Shipping"
          description="What to expect when your order is prepared and delivered across the Philippines."
        />
        <PolicyMeta policy="Shipping" />
        <div className="mt-8 space-y-6">
          <p>We deliver orders across the Philippines. Delivery availability and the estimated arrival window are confirmed with your order details.</p>
          <ul className="list-disc space-y-2 pl-6">
            <li>We prepare your order before handing it to the delivery service.</li>
            <li>Rural or island addresses may require additional transit days.</li>
            <li>Tracking information is shared when your parcel is on its way.</li>
          </ul>
          <p>If your delivery is delayed or does not arrive, contact us with your order number and we will help you with the next steps.</p>
          <p><Link href="/returns" className="text-primary font-medium underline">Returns &amp; exchanges</Link></p>
        </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
