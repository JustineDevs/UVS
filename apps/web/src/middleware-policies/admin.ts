import { NextResponse } from "next/server";
import { NextRequest, type NextFetchEvent } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { checkAdminRateLimit } from "@/lib/admin-rate-limit";
import { E2E_SESSION_COOKIE } from "@/lib/e2e-session-constants";
import { isLocalAuthBypassEnabled } from "@/lib/auth-policy";

async function updateSupabaseSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request: { headers: request.headers } });
  if (
    process.env.UVS_E2E_REAL_SESSION === "1" &&
    process.env.VERCEL !== "1" &&
    (process.env.UVS_E2E_LOCAL === "1" || process.env.NODE_ENV === "development") &&
    request.cookies.has(E2E_SESSION_COOKIE)
  ) return response;
  // Keep the documented local-auth development mode consistent with the page/session layer.
  // Never allow this bypass in production, even if a stale environment value is present.
  if (isLocalAuthBypassEnabled()) {
    return response;
  }
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: request.headers } });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user && request.nextUrl.pathname.startsWith("/admin")) {
    const signIn = request.nextUrl.clone(); signIn.pathname = "/login"; signIn.searchParams.set("callbackUrl", request.nextUrl.pathname); return NextResponse.redirect(signIn);
  }
  return response;
}

function ensureRequestId(request: NextRequest): {
  id: string;
  requestHeaders: Headers;
} {
  const incoming =
    request.headers.get("x-request-id")?.trim() ||
    request.headers.get("x-correlation-id")?.trim();
  const id =
    incoming && incoming.length > 0 ? incoming.slice(0, 128) : crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", id);
  return { id, requestHeaders };
}

async function hasSupabaseUser(request: NextRequest): Promise<boolean> {
  if (isLocalAuthBypassEnabled()) return true;
  if (
    process.env.UVS_E2E_REAL_SESSION === "1" &&
    process.env.VERCEL !== "1" &&
    (process.env.UVS_E2E_LOCAL === "1" || process.env.NODE_ENV === "development") &&
    request.cookies.has(E2E_SESSION_COOKIE)
  ) return true;
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return false;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: () => undefined,
    },
  });
  const { data } = await supabase.auth.getUser();
  return Boolean(data.user);
}

export default async function middleware(req: NextRequest, _event: NextFetchEvent) {
  const { id: requestId, requestHeaders } = ensureRequestId(req);
  const requestWithId = new NextRequest(req, { headers: requestHeaders });
  const p = req.nextUrl.pathname;
  // Route handlers own the authoritative admin permission check. Do not let
  // shared middleware validation or the IP limiter turn an unauthenticated
  // request into 400/429 before the handler can return its 401/403 response.
  // Authenticated requests continue through the existing protections below.
  const isAdminApi = p.startsWith("/api/admin");
  const authenticatedAdminApi = isAdminApi ? await hasSupabaseUser(requestWithId) : true;
  if (isAdminApi && !authenticatedAdminApi) {
    const apiResponse = NextResponse.next({ request: { headers: requestHeaders } });
    apiResponse.headers.set("x-request-id", requestId);
    return apiResponse;
  }
  if ((p.startsWith("/api/admin") || p.startsWith("/api/integrations")) &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const isSignedWebhook = p.includes("/webhook");
    const idempotencyKey = req.headers.get("idempotency-key")?.trim() ?? "";
    if (!isSignedWebhook && !/^[A-Za-z0-9._:-]{8,200}$/.test(idempotencyKey)) {
      const invalid = NextResponse.json({ error: "Idempotency-Key is required" }, { status: 400 });
      invalid.headers.set("x-request-id", requestId);
      return invalid;
    }
    const contentType = req.headers.get("content-type")?.split(";", 1)[0].trim();
    const contentLength = Number(req.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 1_048_576) {
      const limited = NextResponse.json({ error: "Request body too large" }, { status: 413 });
      limited.headers.set("x-request-id", requestId);
      return limited;
    }
    if (contentType && contentType !== "application/json" && contentType !== "multipart/form-data") {
      const invalid = NextResponse.json({ error: "Unsupported content type" }, { status: 415 });
      invalid.headers.set("x-request-id", requestId);
      return invalid;
    }
  }
  if (p.startsWith("/api/admin") || p.startsWith("/api/integrations")) {
    const family = p.includes("export") || p.includes("search") || p.includes("lookup")
      ? "enumeration"
      : req.method === "GET" ? "read" : "mutation";
    const identity = requestWithId.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const policy = family === "mutation"
      ? { limit: 120, window: 60 }
      : family === "enumeration" ? { limit: 30, window: 60 } : { limit: 300, window: 60 };
    const rate = await checkAdminRateLimit(`${identity}:${family}`, policy.limit, policy.window);
    if (!rate.allowed) {
      const limited = NextResponse.json({ error: "Too many requests" }, { status: 429 });
      limited.headers.set("retry-after", String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))));
      limited.headers.set("x-request-id", requestId);
      return limited;
    }
  }
  // API handlers own authentication and authorization. Avoid a second Supabase
  // session lookup here; it added an upstream round trip to every admin and
  // integration request while the route immediately revalidated the session.
  if (p.startsWith("/api/")) {
    const apiResponse = NextResponse.next({ request: { headers: requestHeaders } });
    apiResponse.headers.set("x-request-id", requestId);
    return apiResponse;
  }
  const response = await updateSupabaseSession(requestWithId);
  if (response instanceof NextResponse) {
    response.headers.set("x-request-id", requestId);
    return response;
  }
  const fallback = NextResponse.next({
    request: { headers: requestHeaders },
  });
  fallback.headers.set("x-request-id", requestId);
  return fallback;
}
