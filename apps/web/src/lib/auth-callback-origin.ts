/**
 * Accept only storefront origins that are owned by this deployment.
 * Explicitly listing the dev alias prevents preview OAuth from falling back
 * to the production origin when Vercel does not preserve the forwarded host.
 */
export function isAllowedBrowserOrigin(value: string, configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) return false;
    const configuredOrigin = configuredSiteUrl?.trim()
      ? new URL(configuredSiteUrl).origin
      : null;
    const isConfiguredPublicOrigin = configuredOrigin ? url.origin === configuredOrigin : false;
    return (
      isConfiguredPublicOrigin ||
      (!configuredOrigin && (
        url.origin === "https://uvmusicstore.shop" ||
        url.origin === "https://preview.uvmusicstore.shop"
      )) ||
      url.hostname.endsWith("-justinedevs-projects.vercel.app") ||
      ["localhost", "127.0.0.1"].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

/** Preserve the browser-facing deployment origin during OAuth completion. */
export function resolveAuthCallbackOrigin(
  request: Request,
  requestedOrigin: string | null,
): string {
  if (requestedOrigin && isAllowedBrowserOrigin(requestedOrigin)) {
    return new URL(requestedOrigin).origin;
  }

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",", 1)[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",", 1)[0]?.trim();
  if (forwardedProto && forwardedHost) {
    try {
      const forwardedOrigin = new URL(`${forwardedProto}://${forwardedHost}`).origin;
      if (isAllowedBrowserOrigin(forwardedOrigin)) return forwardedOrigin;
    } catch {
      // Fall through to the request URL for malformed proxy metadata.
    }
  }

  return new URL(request.url).origin;
}
