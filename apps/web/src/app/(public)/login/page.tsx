import type { Metadata } from "next";
import { Alert, AlertDescription, AlertTitle } from "@universal-music-store/ui";
import { describeAuthSignInError } from "@/lib/auth-sign-in-errors";
import { WatermelonSignIn } from "@/components/WatermelonSignIn";
import { buildPageMetadata, SEO_KEYWORDS } from "@/lib/seo";
import { safeInternalPath } from "@/lib/safe-internal-path";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

export const metadata: Metadata = buildPageMetadata({
  title: "Login",
  description: "Log in to access your account and order history with Google.",
  path: "/login",
  keywords: [...SEO_KEYWORDS.utility],
  noindex: true,
});

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string; reauth?: string }> }) {
  const sp = await searchParams;
  const callback = safeInternalPath(sp.callbackUrl, "/account/profile");
  const authErr = describeAuthSignInError(sp.error);
  return (
    <CmsEditableStorefrontPage slug="login" mode="prepend">
      <>
      <WatermelonSignIn callbackUrl={callback} reauth={sp.reauth === "1"} />
      {sp.error ? <div className="mx-auto max-w-md px-6 pb-8"><Alert variant="destructive"><AlertTitle>Login did not complete</AlertTitle><AlertDescription><p className="leading-relaxed opacity-95">{authErr.hint}</p><details className="mt-3 text-xs"><summary className="cursor-pointer font-medium opacity-80">Details for support</summary><p className="mt-2 font-mono opacity-80">{authErr.codeLabel}</p></details></AlertDescription></Alert></div> : null}
      </>
    </CmsEditableStorefrontPage>
  );
}
