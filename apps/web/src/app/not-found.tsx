import type { Metadata } from "next";
import { HttpErrorPage } from "@/components/HttpErrorPage";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

export const dynamic = "force-static";

/**
 * Global 404 for unmatched URLs. Route-specific not-found pages under `(public)`
 * still receive the normal public layout; the root fallback must remain isolated
 * from navigation-only client providers during static prerendering.
 */
export default function NotFound() {
  return <HttpErrorPage code={404} fullPage />;
}
