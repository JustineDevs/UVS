import type { Metadata } from "next";
import { CheckoutClient } from "./checkout-client";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Checkout",
  description: "Complete your order and review shipping, payment, and delivery details.",
  path: "/checkout",
  keywords: [...SEO_KEYWORDS.utility],
  noindex: true,
});

export default async function CheckoutPage() {
  return (
    <CmsEditableStorefrontPage slug="checkout" mode="prepend">
      <CheckoutClient />
    </CmsEditableStorefrontPage>
  );
}
