import { isSameOriginMutation } from "@/lib/request-origin";
import { workerApiUrl } from "@/lib/worker-api-url";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";

export const dynamic = "force-dynamic";
const MAX_CHECKOUT_BODY_BYTES = 64 * 1024;

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) return Response.json({ error: "Cross-site mutation rejected" }, { status: 403 });
  const bounded = await readBoundedRequestBody(request, MAX_CHECKOUT_BODY_BYTES);
  if (bounded.tooLarge) return Response.json({ error: "Request body too large" }, { status: 413 });
  const body = bounded.body;
  let upstream: Response;
  try {
    const previewUrl = workerApiUrl("/store/checkout/preview");
    if (!previewUrl) return Response.json({ error: "Checkout shipping is unavailable." }, { status: 503 });
    upstream = await fetch(previewUrl, { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body, cache: "no-store" });
  } catch {
    return Response.json({ error: "Checkout shipping is unavailable." }, { status: 503 });
  }
  if (!upstream.ok) {
    return Response.json(
      { error: "Checkout shipping is unavailable.", upstreamStatus: upstream.status },
      { status: upstream.status },
    );
  }
  return new Response(await upstream.text(), { status: upstream.status, headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json", "Cache-Control": "no-store" } });
}
