import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { readResponseJson } from "./read-response-json";

type CmsRedirectRule = {
  toPath: string;
  statusCode: number;
  preserveQuery: boolean;
};

type CachedCmsRedirect = {
  expiresAt: number;
  rule: CmsRedirectRule | null;
};

const CMS_REDIRECT_CACHE_TTL_MS = 30_000;
const cmsRedirectCache = new Map<string, CachedCmsRedirect>();
const cmsRedirectInFlight = new Map<string, Promise<CmsRedirectRule | null>>();

async function loadCmsRedirect(pathname: string): Promise<CmsRedirectRule | null> {
  const now = Date.now();
  const cached = cmsRedirectCache.get(pathname);
  if (cached && cached.expiresAt > now) return cached.rule;

  const inFlight = cmsRedirectInFlight.get(pathname);
  if (inFlight) return inFlight;

  const request = (async () => {
    const url = process.env.SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
    if (!url || !key) return null;

    const rest = `${url.replace(/\/$/, "")}/rest/v1/cms_redirects?from_path=eq.${encodeURIComponent(pathname)}&active=eq.true&select=to_path,status_code,preserve_query&limit=1`;
    try {
      const res = await fetch(rest, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
        },
        next: { revalidate: 120, tags: ["cms:redirects"] },
      });
      if (!res.ok) return null;
      const rows = await readResponseJson<
        { to_path: string; status_code: number; preserve_query?: boolean }[]
      >(res, []);
      const row = rows?.[0];
      if (!row || typeof row.to_path !== "string") return null;
      return {
        toPath: row.to_path,
        statusCode: row.status_code,
        preserveQuery: row.preserve_query === true,
      } satisfies CmsRedirectRule;
    } catch {
      return null;
    }
  })();

  cmsRedirectInFlight.set(pathname, request);
  try {
    const rule = await request;
    cmsRedirectCache.set(pathname, {
      expiresAt: Date.now() + CMS_REDIRECT_CACHE_TTL_MS,
      rule,
    });
    return rule;
  } finally {
    if (cmsRedirectInFlight.get(pathname) === request)
      cmsRedirectInFlight.delete(pathname);
  }
}

export async function tryCmsRedirect(request: NextRequest): Promise<NextResponse | null> {
  const pathname = request.nextUrl.pathname;
  if (pathname.startsWith("/api") || pathname.startsWith("/_next")) return null;
  const rule = await loadCmsRedirect(pathname);
  if (!rule) return null;
  const base = rule.toPath.startsWith("http")
    ? new URL(rule.toPath)
    : new URL(rule.toPath.startsWith("/") ? rule.toPath : `/${rule.toPath}`, request.url);
  if (rule.preserveQuery && request.nextUrl.search) {
    const incoming = new URLSearchParams(request.nextUrl.search);
    incoming.forEach((v, k) => {
      if (!base.searchParams.has(k)) base.searchParams.set(k, v);
    });
  }
  return NextResponse.redirect(
    base.toString(),
    rule.statusCode >= 300 && rule.statusCode < 400 ? rule.statusCode : 301,
  );
}
