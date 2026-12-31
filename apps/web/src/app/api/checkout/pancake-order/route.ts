import { getStorefrontSession } from "@/lib/auth";
import { isSameOriginMutation } from "@/lib/request-origin";
import { getRequestIp, rateLimitFixedWindow } from "@/lib/storefront-api-rate-limit";
import { loadCustomerProfile } from "@/lib/server-customer-profile";
import { profileToPancakeCheckoutAddress } from "@/lib/checkout-address";
import { storefrontShippingAddressSchema } from "@universal-music-store/validation";
import { workerApiUrl } from "@/lib/worker-api-url";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";

export const dynamic = "force-dynamic";
const MAX_CHECKOUT_BODY_BYTES = 64 * 1024;

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) {
    return Response.json({ error: "Cross-site mutation rejected" }, { status: 403 });
  }
  const key = request.headers.get("Idempotency-Key")?.trim();
  if (!key || key.length > 255) {
    return Response.json({ error: "idempotency_key_required" }, { status: 400 });
  }
  const ip = getRequestIp(request);
  const rateLimit = await rateLimitFixedWindow(`pancake-order:${ip}`, 10, 60_000);
  if (!rateLimit.ok) {
    return Response.json(
      { error: "Too many requests", retryAfter: rateLimit.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSec) } },
    );
  }
  const session = await getStorefrontSession();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return Response.json({ error: "Sign in to checkout." }, { status: 401 });

  const bounded = await readBoundedRequestBody(request, MAX_CHECKOUT_BODY_BYTES);
  if (bounded.tooLarge) return Response.json({ error: "Request body too large" }, { status: 413 });
  let input: unknown;
  try {
    input = JSON.parse(bounded.body);
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return Response.json({ error: "invalid_order" }, { status: 400 });
  }
  const body = input as Record<string, unknown>;
  const paymentMethod = body.paymentMethod === undefined ? "cod" : body.paymentMethod;
  if (paymentMethod !== "cod" && paymentMethod !== "gateway") {
    return Response.json({ error: "invalid_payment_method" }, { status: 400 });
  }
  const lines = body.lines;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 50) {
    return Response.json({ error: "lines_required" }, { status: 400 });
  }
  if (
    lines.some(
      (line) =>
        !line ||
        typeof line !== "object" ||
        Array.isArray(line) ||
        typeof (line as Record<string, unknown>).variantId !== "string" ||
        typeof (line as Record<string, unknown>).quantity !== "number",
    )
  ) {
    return Response.json({ error: "invalid_lines" }, { status: 400 });
  }

  const profile = await loadCustomerProfile(email);
  const submittedAddress = storefrontShippingAddressSchema.safeParse(body.shippingAddress);
  if (submittedAddress.success && !submittedAddress.data.postalCode?.trim()) {
    return Response.json({ error: "A postal code is required for checkout." }, { status: 400 });
  }
  if (!profile && !submittedAddress.success) {
    return Response.json({ error: "Complete your delivery profile before checkout." }, { status: 400 });
  }
  const profileAddress = profile ? profileToPancakeCheckoutAddress(profile) : null;
  const shippingAddress = submittedAddress.success
    ? {
        address: [submittedAddress.data.line1, submittedAddress.data.line2].filter(Boolean).join(", ").slice(0, 300),
        fullName: submittedAddress.data.fullName,
        phoneNumber: submittedAddress.data.phone,
        province: submittedAddress.data.province,
        district: submittedAddress.data.city,
        commune: submittedAddress.data.barangay ?? "",
        postCode: submittedAddress.data.postalCode ?? "",
        countryCode: submittedAddress.data.country,
      }
    : profileAddress;
  if (!shippingAddress) {
    return Response.json(
      { error: "A postal code and barangay are required for checkout." },
      { status: 400 },
    );
  }

  let upstream: Response;
  try {
    const internalApiKey = process.env.INTERNAL_API_KEY?.trim();
    if (!internalApiKey) {
      return Response.json({ error: "Checkout is unavailable." }, { status: 503 });
    }
    const orderUrl = workerApiUrl("/store/pancake/orders");
    if (!orderUrl) return Response.json({ error: "Checkout is unavailable." }, { status: 503 });
    upstream = await fetch(orderUrl, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "Idempotency-Key": key,
        "X-Internal-API-Key": internalApiKey,
      },
      body: JSON.stringify({
        lines,
        fullName: shippingAddress.fullName,
        phone: shippingAddress.phoneNumber,
        email,
        shippingAddress,
        shippingMethodId: body.shippingMethodId === "nationwide" ? "nationwide" : undefined,
        quoteFingerprint: typeof body.quoteFingerprint === "string" ? body.quoteFingerprint : undefined,
        paymentMethod,
        gatewayMethod: body.gatewayMethod === "qrph" || body.gatewayMethod === "card"
          ? body.gatewayMethod
          : undefined,
        note: typeof body.note === "string" ? body.note.slice(0, 2_000) : "",
      }),
      cache: "no-store",
    });
  } catch {
    return Response.json({ error: "Checkout is unavailable." }, { status: 503 });
  }
  if (!upstream.ok) {
    return Response.json(
      { error: "Checkout is unavailable.", upstreamStatus: upstream.status },
      { status: upstream.status },
    );
  }
  const responseBody = await upstream.text();
  return new Response(responseBody, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json", "Cache-Control": "no-store" },
  });
}
