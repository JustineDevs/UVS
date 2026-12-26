import { NextRequest, NextResponse } from "next/server";
import { completeAdminOAuth } from "@/lib/auth";
import { resolveAuthCallbackOrigin } from "@/lib/auth-callback-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeInternalPath } from "@/lib/safe-internal-path";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next");
  const destination = safeInternalPath(next, "/account/profile");
  const origin = resolveAuthCallbackOrigin(
    request,
    request.nextUrl.searchParams.get("origin"),
  );
  if (!code) return NextResponse.redirect(new URL("/login?error=OAuthCallback", origin));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=OAuthCallback", origin));
  const { data } = await supabase.auth.getUser();
  const googleIdentity = data.user?.identities?.find((identity) => identity.provider === "google");
  const adminDestination = destination === "/admin" || destination.startsWith("/admin/");
  const session = adminDestination && data.user
    ? await completeAdminOAuth(data.user, googleIdentity?.id)
    : data.user;
  if (!session) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=AccessDenied", origin));
  }
  return NextResponse.redirect(new URL(destination, origin));
}
