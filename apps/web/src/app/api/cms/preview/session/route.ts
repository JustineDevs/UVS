import { NextResponse } from "next/server";
import { createSupabaseClient } from "@universal-music-store/platform-data";
import { parseBoundedJson } from "@/lib/bounded-request-body";
import { requireStaffApiSessionAny } from "@/lib/requireStaffSession";
import { resolveStaffOrganization } from "@/lib/staff-organization";
import { createCmsPreviewBootstrap, createCmsPreviewSession, CMS_PREVIEW_SESSION_COOKIE, CMS_PREVIEW_SESSION_TTL_SECONDS, cmsPreviewOrganizationId, readCmsPreviewBootstrap } from "@/lib/cms-preview-session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const parsed = await parseBoundedJson(request, 16 * 1024);
  if (parsed.tooLarge) return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  if (!parsed.valid || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  const body = parsed.value as Record<string, unknown>;
  const bootstrap = typeof body.bootstrap === "string" ? body.bootstrap.trim() : "";
  if (bootstrap) {
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const session = readCmsPreviewBootstrap(bootstrap, slug || "/");
    const requestedKind = body.kind === "blog" ? "blog" : "page";
    const organizationId = cmsPreviewOrganizationId();
    if (!session || session.kind !== requestedKind || (organizationId && session.organizationId !== organizationId)) return NextResponse.json({ error: "invalid_preview_bootstrap" }, { status: 401 });
    const response = NextResponse.json({ ok: true, expiresIn: CMS_PREVIEW_SESSION_TTL_SECONDS });
    const cookie = createCmsPreviewSession(session);
    if (!cookie) return NextResponse.json({ error: "preview_session_not_configured" }, { status: 503 });
    response.cookies.set(CMS_PREVIEW_SESSION_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: CMS_PREVIEW_SESSION_TTL_SECONDS });
    return response;
  }
  const auth = await requireStaffApiSessionAny(["content:read", "content:write"]);
  if (!auth.ok) return auth.response;
  const rawSlug = typeof body.slug === "string" ? body.slug.trim() : "";
  const isHomepage = rawSlug === "/" || rawSlug.toLowerCase() === "home";
  const slug = isHomepage ? "/" : rawSlug.replace(/^\/+|\/+$/g, "");
  const locale = typeof body.locale === "string" && body.locale.trim() ? body.locale.trim() : "en";
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const kind = body.kind === "blog" ? "blog" : "page";
  if (!slug || (!isHomepage && !token) || slug.length > 300 || locale.length > 20 || token.length > 512) return NextResponse.json({ error: "slug_locale_token_required" }, { status: 400 });
  const localAdminBypass =
    process.env.NODE_ENV !== "production" &&
    process.env.UVS_E2E_LOCAL === "1" &&
    process.env.UVS_E2E_REAL_SESSION !== "1" &&
    auth.session.user.email?.trim().toLowerCase() === "local-admin@example.com";
  let organization: { id: string } | null = null;
  if (localAdminBypass) {
    organization = {
      id:
        process.env.CMS_ORGANIZATION_ID?.trim() ||
        process.env.DEFAULT_ORGANIZATION_ID?.trim() ||
        "uvs-preview",
    };
  } else {
    let supabase: ReturnType<typeof createSupabaseClient>;
    try {
      supabase = createSupabaseClient();
    } catch {
      return NextResponse.json({ error: "preview_unavailable" }, { status: 503 });
    }
    organization = await resolveStaffOrganization(supabase, auth.session.user.email);
  }
  if (!organization) return NextResponse.json({ error: "organization_required" }, { status: 403 });
  if (!isHomepage && !localAdminBypass) {
    // Production and real authenticated sessions must prove that the preview
    // token belongs to the requested organization before minting a session.
    const supabase = createSupabaseClient();
    const table = kind === "blog" ? "cms_blog_posts" : "cms_pages";
    const { data, error } = await supabase.from(table).select("id").eq("organization_id", organization.id).eq("slug", slug).eq("locale", locale).eq("preview_token", token).maybeSingle();
    if (error) return NextResponse.json({ error: "preview_unavailable" }, { status: 503 });
    if (!data) return NextResponse.json({ error: "preview_not_found" }, { status: 404 });
  }
  const value = createCmsPreviewSession({ slug, locale, token: isHomepage ? "home" : token, kind, organizationId: organization.id });
  if (!value) return NextResponse.json({ error: "preview_session_not_configured" }, { status: 503 });
  const bootstrapTicket = createCmsPreviewBootstrap({ slug, locale, token: isHomepage ? "home" : token, kind, organizationId: organization.id });
  if (!bootstrapTicket) return NextResponse.json({ error: "preview_session_not_configured" }, { status: 503 });
  const response = NextResponse.json({ ok: true, slug, locale, expiresIn: CMS_PREVIEW_SESSION_TTL_SECONDS, bootstrap: bootstrapTicket });
  response.cookies.set(CMS_PREVIEW_SESSION_COOKIE, value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: CMS_PREVIEW_SESSION_TTL_SECONDS });
  return response;
}
