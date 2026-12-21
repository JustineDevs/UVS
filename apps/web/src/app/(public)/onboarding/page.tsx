import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OnboardingClient } from "./onboarding-client";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { safeInternalPath } from "@/lib/safe-internal-path";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";
import { getStorefrontSession } from "@/lib/auth";

export const metadata: Metadata = buildPageMetadata({
  title: "Welcome",
  description: "Complete your onboarding details.",
  path: "/onboarding",
  keywords: [...SEO_KEYWORDS.utility],
  noindex: true,
});

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = safeInternalPath(rawNext, "/account/profile");
  const session = await getStorefrontSession();
  if (!session) {
    redirect(
      `/login?callbackUrl=${encodeURIComponent(`/onboarding?next=${encodeURIComponent(nextPath)}`)}`,
    );
  }
  return (
    <CmsEditableStorefrontPage slug="onboarding" mode="prepend">
      <main className="storefront-page-shell mx-auto max-w-lg py-10">
      <Suspense fallback={<p className="text-sm text-on-surface-variant">Loading…</p>}>
        <OnboardingClient nextPath={nextPath} />
      </Suspense>
      </main>
    </CmsEditableStorefrontPage>
  );
}
