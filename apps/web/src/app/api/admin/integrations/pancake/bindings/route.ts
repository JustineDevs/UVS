import { proxyWorkerAdminRoute } from "@/lib/worker-admin-route-proxy";
import { adminPancakeBindingStatusResponseSchema } from "@/lib/admin-api-contracts";

export const dynamic = "force-dynamic";

/** Session-authenticated proxy for selecting the shop used by the storefront projection. */
export async function POST(request: Request): Promise<Response> {
  return proxyWorkerAdminRoute(request, "/api/admin/integrations/pancake/bindings");
}

export async function GET(request: Request): Promise<Response> {
  return proxyWorkerAdminRoute(request, "/api/admin/integrations/pancake/bindings", adminPancakeBindingStatusResponseSchema);
}
