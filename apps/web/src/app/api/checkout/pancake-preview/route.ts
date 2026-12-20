import { isSameOriginMutation } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

function workerUrl(path: string): string {
  const base = process.env.API_URL?.trim().replace(/\/$/, "");
  if (!base) throw new Error("Worker API is not configured.");
  return `${base}${path}`;
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) return Response.json({ error: "Cross-site mutation rejected" }, { status: 403 });
  const body = await request.text();
  let upstream: Response;
  try {
    upstream = await fetch(workerUrl("/store/checkout/preview"), { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body, cache: "no-store" });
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
