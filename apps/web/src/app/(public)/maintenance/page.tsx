import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { HttpErrorPage } from "@/components/HttpErrorPage";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Maintenance",
  description: "Temporary maintenance notice.",
  path: "/maintenance",
  keywords: [...SEO_KEYWORDS.utility],
  noindex: true,
});

export const dynamic = "force-dynamic";

export default function MaintenancePage() {
  const maintenanceEnabled = ["true", "1"].includes(
    process.env.NEXT_PUBLIC_MAINTENANCE_MODE?.trim().toLowerCase() ?? "",
  );
  if (!maintenanceEnabled) notFound();

  return (
    <CmsEditableStorefrontPage slug="maintenance" mode="prepend">
      <HttpErrorPage
        code={503}
        title="We will be right back"
        description="The shop is temporarily unavailable while we perform updates. Please try again in a few minutes."
      />
    </CmsEditableStorefrontPage>
  );
}
