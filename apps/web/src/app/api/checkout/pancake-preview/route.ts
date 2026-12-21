import { isSameOriginMutation } from "@/lib/request-origin";
import { workerApiUrl } from "@/lib/worker-api-url";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) return Response.json({ error: "Cross-site mutation rejected" }, { status: 403 });
  const body = await request.text();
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
