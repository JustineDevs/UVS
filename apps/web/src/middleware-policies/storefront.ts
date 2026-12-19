import { type NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { tryCmsRedirect } from "@/lib/cms-redirect";
import { E2E_SESSION_COOKIE } from "@/lib/e2e-session-constants";
import {
  applyCmsPreviewHeaders,
  isCmsPreviewRequest,
  stripRawCmsPreviewToken,
} from "@/lib/cms-preview-policy";
import { isLocalAuthBypassEnabled } from "@/lib/auth-policy";

async function updateSupabaseSession(
  request: NextRequest,
): Promise<NextResponse> {
  let response = NextResponse.next({ request: { headers: request.headers } });
  if (
    process.env.UVS_E2E_REAL_SESSION === "1" &&
    process.env.VERCEL !== "1" &&
    (process.env.UVS_E2E_LOCAL === "1" ||
      process.env.NODE_ENV === "development") &&
    request.cookies.has(E2E_SESSION_COOKIE)
  )
    return response;
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request: { headers: request.headers } });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (request.nextUrl.pathname.startsWith("/account")) {
    if (!data.user) {
      const signIn = request.nextUrl.clone();
      signIn.pathname = "/login";
      signIn.searchParams.set(
        "callbackUrl",
        request.nextUrl.pathname === "/account"
          ? "/account/profile"
          : request.nextUrl.pathname,
      );
      return NextResponse.redirect(signIn);
    }
  }
  return response;
}

function isAuthDisabledForQa(): boolean {
  if (process.env.UVS_E2E_LOCAL === "1" && process.env.VERCEL !== "1")
    return true;
  return isLocalAuthBypassEnabled();
}

function ensureRequestId(request: NextRequest): {
  id: string;
  requestHeaders: Headers;
} {
  const incoming =
    request.headers.get("x-request-id")?.trim() ||
    request.headers.get("x-correlation-id")?.trim();
  const id =
    incoming && incoming.length > 0
      ? incoming.slice(0, 128)
      : crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", id);
  return { id, requestHeaders };
}

/** Match the maintenance route itself and its Next.js-owned descendants only. */
export function isMaintenancePath(pathname: string): boolean {
  return pathname === "/maintenance" || pathname.startsWith("/maintenance/");
}

export default async function middleware(
  request: NextRequest,
  _event: NextFetchEvent,
) {
  const { id: requestId, requestHeaders } = ensureRequestId(request);
  const requestWithId = new NextRequest(request, {
    headers: requestHeaders,
  });

  // Raw preview tokens must never be reflected by Next's RSC/dev payloads or
  // retained in browser history. Preview access is established only through
  // the signed HttpOnly session cookie.
  const cleanUrl = stripRawCmsPreviewToken(requestWithId.nextUrl);
  if (cleanUrl) {
    const response = NextResponse.redirect(cleanUrl);
    response.headers.set("x-request-id", requestId);
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }

  const isPreview = isCmsPreviewRequest(requestWithId);
  const finish = (response: NextResponse) => {
    response.headers.set("x-request-id", requestId);
    if (isPreview) applyCmsPreviewHeaders(response.headers);
    return response;
  };

  const maintenanceRaw =
    process.env.NEXT_PUBLIC_MAINTENANCE_MODE?.trim().toLowerCase() ?? "";
  const path = requestWithId.nextUrl.pathname;
  const maintenanceEnabled = maintenanceRaw === "true" || maintenanceRaw === "1";
  const isMaintenanceRoute = isMaintenancePath(path);
  if (!maintenanceEnabled && isMaintenanceRoute) {
    // The maintenance UI is only a representation of an active outage. Do
    // not expose it as a directly browsable page when the operational flag is off.
    const home = requestWithId.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    const response = NextResponse.redirect(home, {
      status: 307,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
    return finish(response);
  }
  if (maintenanceEnabled) {
    const maintenanceHeaders = {
      "Cache-Control": "no-store, max-age=0",
      "Retry-After": "300",
    };
    const allowed =
      isMaintenanceRoute ||
      path.startsWith("/api/") ||
      path.startsWith("/_next");
    if (!allowed) {
      const u = requestWithId.nextUrl.clone();
      u.pathname = "/maintenance";
      u.search = "";
      // Keep the maintenance UI, but preserve the protocol contract: this is
      // a temporary service outage, not a successful redirect to a normal page.
      const res = NextResponse.rewrite(u, {
        status: 503,
        headers: maintenanceHeaders,
      });
      return finish(res);
    }
    if (isMaintenanceRoute) {
      return finish(
        NextResponse.next({
          request: { headers: requestHeaders },
          status: 503,
          headers: maintenanceHeaders,
        }),
      );
    }
  }

  // API route handlers perform their own session and authorization checks. Do
  // not spend a second Supabase lookup or CMS redirect query in middleware.
  if (requestWithId.nextUrl.pathname.startsWith("/api/")) {
    const apiResponse = NextResponse.next({
      request: { headers: requestHeaders },
    });
    return finish(apiResponse);
  }

  const redirect = await tryCmsRedirect(requestWithId);
  if (redirect) {
    return finish(redirect);
  }

  const res = isAuthDisabledForQa()
    ? null
    : await updateSupabaseSession(requestWithId);
  if (res instanceof NextResponse) {
    return finish(res);
  }
  const fallback = NextResponse.next({
    request: { headers: requestHeaders },
  });
  return finish(fallback);
}
