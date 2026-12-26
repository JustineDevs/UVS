import type { WorkerDatabaseClient } from "./database.ts";
import { verifyWorkerBearerToken, type WorkerAuthClaims } from "./auth.ts";

type Env = { CMS_ADMIN_JWT_SECRET?: string; SUPABASE_URL?: string };

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function organizationId(claims: WorkerAuthClaims): string | null {
  const value = claims.organization_id ?? claims.org_id;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function canRead(claims: WorkerAuthClaims): boolean {
  const permissions = Array.isArray(claims.permissions) ? claims.permissions : [];
  return claims.role === "owner" || claims.role === "admin" || permissions.some((permission) => permission === "*" || permission === "campaigns:read" || permission === "customers:read");
}

export async function handleAdminSegmentsRequest(request: Request, app: WorkerDatabaseClient, env: Env): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.CMS_ADMIN_JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  if (!claims || !canRead(claims)) return json({ error: "forbidden" }, claims ? 403 : 401);
  const organization = organizationId(claims);
  if (!organization) return json({ error: "organization_claim_required" }, 403);
  const result = await app.query<{ id: string; name: string; member_count: number }>(
    "SELECT segment.id::text AS id, segment.name, COUNT(member.id)::int AS member_count FROM public.customer_segments segment LEFT JOIN public.customer_segment_members member ON member.segment_id=segment.id AND member.organization_id=$1 WHERE segment.organization_id=$1 GROUP BY segment.id, segment.name ORDER BY segment.name LIMIT 500",
    [organization],
  );
  return json({ data: result.rows.map((row) => ({ id: String(row.id), name: String(row.name), member_count: Number(row.member_count) || 0 })) });
}
