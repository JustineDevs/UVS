import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import {
  createSupabaseClient,
  getCmsBlogPostBySlugPreview,
  getCmsPageBySlugPreview,
} from "@universal-music-store/platform-data";

import {
  getRequestIp,
  rateLimitFixedWindow,
} from "@/lib/storefront-api-rate-limit";
import { cmsPreviewResponseSchema } from "@/lib/admin-api-contracts";
import { applyCmsPreviewHeaders } from "@/lib/cms-preview-policy";
import { CMS_PREVIEW_SESSION_COOKIE, cmsPreviewOrganizationId, readCmsPreviewSession } from "@/lib/cms-preview-session";

function previewResponse(body: unknown, init?: { status?: number; headers?: Record<string, string> }): Response {
  const headers = new Headers(init?.headers);
  applyCmsPreviewHeaders(headers);
  return Response.json(body, { ...init, headers });
}

export async function GET(req: NextRequest) {
  const ip = getRequestIp(req);
  const rl = await rateLimitFixedWindow(`cms-preview:${ip}`, 60, 60_000);
  if (!rl.ok) {
    return previewResponse(
      { error: "Too many requests", retryAfter: rl.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }
  const slug = req.nextUrl.searchParams.get("slug");
  const kind = req.nextUrl.searchParams.get("kind") ?? "page";
  // Keep preview tenant binding aligned with the Worker/public delivery
  // topology. Production deployments may intentionally provide the CMS
  // tenant through CMS_ORGANIZATION_ID while DEFAULT_ORGANIZATION_ID is a
  // legacy compatibility fallback.
  const organizationId = cmsPreviewOrganizationId();
  if (!slug?.trim() || req.nextUrl.searchParams.has("token")) {
    return previewResponse({ error: "slug required; preview tokens must be exchanged for a session" }, { status: 400 });
  }
  if (!organizationId) {
    return previewResponse({ error: "Preview is not configured" }, { status: 503 });
  }
  let sb: ReturnType<typeof createSupabaseClient>;
  try {
    sb = createSupabaseClient();
  } catch {
    return previewResponse({ error: "Server configuration" }, { status: 503 });
  }
  const session = readCmsPreviewSession((await cookies()).get(CMS_PREVIEW_SESSION_COOKIE)?.value, slug.trim());
  if (!session || (organizationId && session.organizationId !== organizationId) || session.kind !== kind) {
    return previewResponse({ error: "Preview session required" }, { status: 401 });
  }
  const locale = session.locale;
  const token = session.token;
  if (kind === "blog") {
    const row = await getCmsBlogPostBySlugPreview(sb, slug, locale, token, organizationId);
    if (!row) return previewResponse({ error: "Not found" }, { status: 404 });
    const payload = { kind: "blog" as const, data: row };
    const parsed = cmsPreviewResponseSchema.safeParse(payload);
    if (!parsed.success) return previewResponse({ error: "Preview returned an invalid response" }, { status: 502 });
    return previewResponse(parsed.data);
  }
  const row = await getCmsPageBySlugPreview(sb, slug, locale, token, organizationId);
  if (!row) return previewResponse({ error: "Not found" }, { status: 404 });
  const payload = { kind: "page" as const, data: row };
  const parsed = cmsPreviewResponseSchema.safeParse(payload);
  if (!parsed.success) return previewResponse({ error: "Preview returned an invalid response" }, { status: 502 });
  return previewResponse(parsed.data);
}
