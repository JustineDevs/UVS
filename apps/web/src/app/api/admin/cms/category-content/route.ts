import { proxyWorkerAdminRoute } from "@/lib/worker-admin-route-proxy";
import { adminCmsCategoryContentResponseSchema, adminCmsCategoryContentsResponseSchema } from "@/lib/admin-api-contracts";
import { revalidateCmsStorefront } from "@/lib/cms-local-revalidation";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return proxyWorkerAdminRoute(request, "/api/admin/cms/category-content", adminCmsCategoryContentsResponseSchema);
}

export async function POST(request: Request): Promise<Response> {
  const response = await proxyWorkerAdminRoute(request, "/api/admin/cms/category-content", adminCmsCategoryContentResponseSchema);
  if (response.ok) {
    try {
      const body = await request.clone().json() as Record<string, unknown>;
      revalidateCmsStorefront({ collectionHandle: body.collection_handle });
    } catch { /* Worker response remains authoritative when the request body is unavailable. */ }
  }
  return response;
}
