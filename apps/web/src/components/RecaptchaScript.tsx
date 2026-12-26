"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isLocalBrowserHost } from "@/lib/recaptcha-client";
import { isLocalRecaptchaBypassEnabled } from "@/lib/recaptcha";
import { useHydrated } from "@/lib/use-hydrated";

/* eslint-disable no-unused-vars */
declare global {
  interface Window {
    grecaptcha?: {
      ready?(callback: () => void): void;
      execute?(siteKey: string, options: { action: string }): Promise<string>;
    };
  }
}
/* eslint-enable no-unused-vars */

const subscribeToBrowserHost = () => () => {};
const readBrowserHost = () => isLocalBrowserHost();
const readServerHost = () => false;

export function RecaptchaScript() {
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim();
  const hydrated = useHydrated();
  const localHost = useSyncExternalStore(
    subscribeToBrowserHost,
    readBrowserHost,
    readServerHost,
  );
  // Keep the server and hydration output identical; load the script only after
  // the browser hostname has been checked.
  const localBypass = isLocalRecaptchaBypassEnabled() || !hydrated || localHost;
  useEffect(() => {
    if (!siteKey || localBypass) return;
    const markBadge = () => {
      const badge = document.querySelector<HTMLElement>(".grecaptcha-badge");
      if (!badge) return false;
      badge.setAttribute("role", "region");
      badge.setAttribute("aria-label", "Security verification");
      return true;
    };
    if (markBadge()) return;
    const observer = new MutationObserver(() => {
      if (markBadge()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      // reCAPTCHA v3 appends its floating badge outside this component's
      // subtree. Remove that page-owned artifact when the protected surface
      // unmounts so it cannot leak into unrelated routes such as the cart.
      document.querySelectorAll<HTMLElement>(".grecaptcha-badge").forEach((badge) => badge.remove());
      document.querySelectorAll<HTMLScriptElement>("script[data-uvs-recaptcha]").forEach((script) => script.remove());
    };
  }, [localBypass, siteKey]);
  if (!siteKey || localBypass) return null;
  return (
    <script
      data-uvs-recaptcha="true"
      src={`https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`}
      async
      defer
    />
  );
}
