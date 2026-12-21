import { NextResponse } from "next/server";
import { healthSopResponseSchema } from "@/lib/admin-api-contracts";
import { workerApiUrl } from "@/lib/worker-api-url";

export const dynamic = "force-dynamic";

/**
 * SOP-6: quick JSON probe for storefront + Worker reachability (no secrets in response).
 */
export async function GET() {
  const timestamp = new Date().toISOString();

  const workerBaseUrl = workerApiUrl("/readyz");
  let workerReady = false;
  if (workerBaseUrl) {
    try {
      const res = await fetch(workerBaseUrl, {
        cache: "no-store",
        next: { revalidate: 0 },
      });
      workerReady = res.ok;
    } catch {
      workerReady = false;
    }
  }

  const degraded = !workerBaseUrl || !workerReady;
  const workerOrigin = workerBaseUrl ? new URL(workerBaseUrl).origin : null;

  return NextResponse.json(
    healthSopResponseSchema.parse({
      status: degraded ? "degraded" : "ok",
      commerceSource: "cloudflare_worker",
      worker: {
        configured: Boolean(workerBaseUrl),
        readyReachable: workerReady,
        origin: workerOrigin,
      },
      deployment: {
        commitSha: process.env.VERCEL_GIT_COMMIT_SHA?.trim() || process.env.GIT_COMMIT_SHA?.trim() || "unknown",
      },
      timestamp,
    }),
    { status: degraded ? 503 : 200 },
  );
}
