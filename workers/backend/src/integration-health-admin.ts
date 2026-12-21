import type { WorkerDatabaseClient } from "./database.ts";
import { verifyWorkerBearerToken, type WorkerAuthClaims } from "./auth.ts";
type Env = { CMS_ADMIN_JWT_SECRET?: string; SUPABASE_URL?: string; PANCAKE_POS_API_KEY?: string; HITPAY_API_KEY?: string; HITPAY_SALT?: string };
function json(body: Record<string, unknown>, status = 200): Response { return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }); }
function tenant(claims: WorkerAuthClaims): string | null { const value = claims.organization_id ?? claims.org_id; return typeof value === "string" && value.trim() ? value.trim() : null; }
function canRead(claims: WorkerAuthClaims): boolean { const permissions = Array.isArray(claims.permissions) ? claims.permissions : []; return claims.role === "owner" || claims.role === "admin" || permissions.some((value) => value === "*" || value === "settings:read"); }
function integrationStatus(configured: boolean, webhookStatus: "unknown" | "healthy" | "failing"): "healthy" | "degraded" | "unconfigured" {
  if (!configured) return "unconfigured";
  return webhookStatus === "failing" ? "degraded" : "healthy";
}
export async function handleAdminIntegrationHealthRequest(request: Request, database: WorkerDatabaseClient, env: Env): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.CMS_ADMIN_JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  if (!claims) return json({ error: "unauthorized" }, 401); if (!canRead(claims)) return json({ error: "forbidden" }, 403);
  const organizationId = tenant(claims); if (!organizationId) return json({ error: "organization_claim_required" }, 403);
  await database.query("SELECT $1::text AS organization_id", [organizationId]);
  const webhookRows = await database.query<{ provider: string; last_webhook_at: string | null; webhook_status: string | null }>(
    `SELECT provider, max(received_at)::text AS last_webhook_at,
            (array_agg(status ORDER BY received_at DESC))[1] AS webhook_status
       FROM public.payment_webhook_events
      WHERE organization_id = $1
        AND provider IN ('pancake', 'hitpay')
      GROUP BY provider`,
    [organizationId],
  );
  const webhookByProvider = new Map(webhookRows.rows.map((row) => [row.provider, row]));
  const callback = (provider: string): { lastWebhookAt: string | null; webhookStatus: "unknown" | "healthy" | "failing" } => {
    const row = webhookByProvider.get(provider);
    if (!row) return { lastWebhookAt: null, webhookStatus: "unknown" };
    return {
      lastWebhookAt: row.last_webhook_at,
      webhookStatus: row.webhook_status === "failed" ? "failing" : "healthy",
    };
  };
  const configured = Boolean(env.PANCAKE_POS_API_KEY?.trim());
  const hitpayConfigured = Boolean(env.HITPAY_API_KEY?.trim() && env.HITPAY_SALT?.trim());
  const pancakeCallback = callback("pancake");
  const hitpayCallback = callback("hitpay");
  const entries = [
    { provider: "pancake_pos", status: integrationStatus(configured, pancakeCallback.webhookStatus), sdkVersion: "Pancake POS Open API (server-side REST)", ...pancakeCallback, envPresent: configured, note: configured ? (pancakeCallback.webhookStatus === "failing" ? "Pancake POS credentials are present, but the latest callback failed." : "Pancake POS API credentials are present for this Worker process.") : "Missing env: PANCAKE_POS_API_KEY" },
    { provider: "hitpay", status: integrationStatus(hitpayConfigured, hitpayCallback.webhookStatus), sdkVersion: "HitPay Payment Request API (server-side REST)", ...hitpayCallback, envPresent: hitpayConfigured, note: hitpayConfigured ? (hitpayCallback.webhookStatus === "failing" ? "HitPay credentials are present, but the latest webhook failed; reconciliation requires attention." : "HitPay API key and webhook salt are present for this Worker process.") : "Missing env: HITPAY_API_KEY or HITPAY_SALT" },
  ];
  return json({ entries });
}
