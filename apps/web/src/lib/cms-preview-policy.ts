export const PREVIEW_CACHE_CONTROL = "private, no-store, max-age=0";
export const PREVIEW_ROBOTS = "noindex, nofollow, noarchive";

export function isCmsPreviewRequest(request: Request): boolean {
  const url = new URL(request.url);
  return (
    url.searchParams.get("adminPreview") === "1" ||
    url.pathname === "/api/cms/preview" ||
    url.pathname.startsWith("/preview/") ||
    url.pathname === "/blog/preview"
  );
}

export function stripRawCmsPreviewToken(url: URL): URL | null {
  const isPreviewTokenRoute = url.pathname === "/api/cms/preview" || url.pathname === "/blog/preview";
  if (!url.searchParams.has("preview") && !(isPreviewTokenRoute && url.searchParams.has("token"))) return null;
  const clean = new URL(url);
  clean.searchParams.delete("preview");
  if (isPreviewTokenRoute) clean.searchParams.delete("token");
  return clean;
}

export function applyCmsPreviewHeaders(headers: Headers): void {
  headers.set("Cache-Control", PREVIEW_CACHE_CONTROL);
  headers.set("X-Robots-Tag", PREVIEW_ROBOTS);
  headers.set("Referrer-Policy", "no-referrer");
}
