import { NextResponse } from "next/server";
import { withBotIdProtection } from "@/lib/botid-protection";
import { isSameOriginMutation } from "@/lib/request-origin";
import { readResponseJson } from "@/lib/read-response-json";
import { backInStockResponseSchema } from "@/lib/admin-api-contracts";
import { workerApiUrl } from "@/lib/worker-api-url";

export const dynamic = "force-dynamic";

async function handler(request: Request): Promise<Response> {
  if (!isSameOriginMutation(request)) return NextResponse.json({ error: "Cross-site mutation rejected" }, { status: 403 });
  const apiUrl = workerApiUrl("/store/back-in-stock");
  if (!apiUrl) return NextResponse.json({ error: "Catalog unavailable" }, { status: 503 });
  try {
    const upstream = await fetch(apiUrl, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: await request.clone().text(), cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!upstream.ok) return NextResponse.json({ error: "Back-in-stock request could not be completed" }, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
    const payload = await readResponseJson<unknown>(upstream, null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return NextResponse.json({ error: "Catalog service returned an invalid response" }, { status: 502, headers: { "Cache-Control": "no-store" } });
    const parsed = backInStockResponseSchema.safeParse(payload);
    if (!parsed.success) return NextResponse.json({ error: "Catalog service returned an invalid response" }, { status: 502, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(parsed.data, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Catalog unavailable" }, { status: 503 }); }
}
export const POST = withBotIdProtection(handler);
