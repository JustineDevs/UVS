import { proxyWorkerAdminRoute } from "@/lib/worker-admin-route-proxy";

export const dynamic = "force-dynamic";

/** Session-authenticated proxy for rebuilding the selected shop's read projection. */
export async function POST(
  request: Request,
  context: { params: Promise<{ shopId: string }> },
): Promise<Response> {
  const { shopId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(shopId)) {
    return Response.json({ error: "shop_id_invalid" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  return proxyWorkerAdminRoute(request, `/api/admin/integrations/pancake/${encodeURIComponent(shopId)}/reconcile`);
}
