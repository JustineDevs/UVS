import { fetchWorkerSegmentsForAdmin } from "@/lib/worker-admin-bridge";
import { getCorrelationId } from "@/lib/request-correlation";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const response = await fetchWorkerSegmentsForAdmin(new URL(request.url).searchParams.toString());
  return response ?? Response.json({ error: "Worker backend is unavailable", requestId: getCorrelationId(request) }, { status: 503 });
}
