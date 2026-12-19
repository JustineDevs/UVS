import type { WorkerDatabaseClient } from "./database.ts";
import { verifyWorkerBearerToken, type WorkerAuthClaims } from "./auth.ts";
import { executeIdempotently, HyperdriveIdempotencyStore } from "./idempotency.ts";

type Env = { CMS_ADMIN_JWT_SECRET?: string; SUPABASE_URL?: string };
type Settings = {
  maintenanceMode: boolean;
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  cmsLocale: string;
  merchantCountry: string;
  featureFlags: { reviews: boolean; experiments: boolean };
  retentionDays: number;
  lowStockThreshold: number;
  rateLimits: { checkoutIntentPerMinute: number; checkoutBurstPerMinute: number; checkoutMaxPer15Minutes: number };
  pickup: { name: string; phone: string; province: string; city: string; area: string; address: string };
  policyLinks: { shipping: string; returns: string; terms: string; privacy: string; cookies: string; accessibility: string; warrantyPdf: string };
};

const defaults: Settings = {
  maintenanceMode: false, storeName: "Universal Music Store", supportEmail: "contact@universal-music-store.store", supportPhone: "", cmsLocale: "en", merchantCountry: "PH",
  featureFlags: { reviews: true, experiments: true }, retentionDays: 730, lowStockThreshold: 1000,
  rateLimits: { checkoutIntentPerMinute: 24, checkoutBurstPerMinute: 8, checkoutMaxPer15Minutes: 30 },
  pickup: { name: "Universal Music Store", phone: "", province: "Cavite", city: "General Trias", area: "Navarro", address: "" },
  policyLinks: { shipping: "/shipping", returns: "/returns", terms: "/terms", privacy: "/privacy", cookies: "/cookies", accessibility: "/accessibility", warrantyPdf: "" },
};

function record(value: unknown): Record<string, unknown> { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function text(value: unknown, fallback: string, max = 320): string { return typeof value === "string" && value.trim().length <= max ? value.trim() : fallback; }
function bool(value: unknown, fallback: boolean): boolean { return typeof value === "boolean" ? value : fallback; }
function integer(value: unknown, fallback: number, min: number, max: number): number { return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : fallback; }
function link(value: unknown, fallback: string): string { const candidate = text(value, fallback, 2048); if (candidate.startsWith("/")) return candidate; try { return new URL(candidate).protocol === "https:" ? candidate : fallback; } catch { return fallback; } }

function merge(value: unknown): Settings {
  const input = record(value); const flags = record(input.featureFlags); const limits = record(input.rateLimits); const pickup = record(input.pickup); const links = record(input.policyLinks);
  return {
    ...defaults,
    maintenanceMode: bool(input.maintenanceMode, defaults.maintenanceMode), storeName: text(input.storeName, defaults.storeName), supportEmail: text(input.supportEmail, defaults.supportEmail), supportPhone: text(input.supportPhone, defaults.supportPhone), cmsLocale: text(input.cmsLocale, defaults.cmsLocale, 16), merchantCountry: text(input.merchantCountry, defaults.merchantCountry, 3).toUpperCase(),
    featureFlags: { reviews: bool(flags.reviews, defaults.featureFlags.reviews), experiments: bool(flags.experiments, defaults.featureFlags.experiments) },
    retentionDays: integer(input.retentionDays, defaults.retentionDays, 1, 3650), lowStockThreshold: integer(input.lowStockThreshold, defaults.lowStockThreshold, 0, 10000000),
    rateLimits: { checkoutIntentPerMinute: integer(limits.checkoutIntentPerMinute, defaults.rateLimits.checkoutIntentPerMinute, 1, 10000), checkoutBurstPerMinute: integer(limits.checkoutBurstPerMinute, defaults.rateLimits.checkoutBurstPerMinute, 1, 10000), checkoutMaxPer15Minutes: integer(limits.checkoutMaxPer15Minutes, defaults.rateLimits.checkoutMaxPer15Minutes, 1, 100000) },
    pickup: { name: text(pickup.name, defaults.pickup.name), phone: text(pickup.phone, defaults.pickup.phone), province: text(pickup.province, defaults.pickup.province), city: text(pickup.city, defaults.pickup.city), area: text(pickup.area, defaults.pickup.area), address: text(pickup.address, defaults.pickup.address, 1000) },
    policyLinks: { shipping: link(links.shipping, defaults.policyLinks.shipping), returns: link(links.returns, defaults.policyLinks.returns), terms: link(links.terms, defaults.policyLinks.terms), privacy: link(links.privacy, defaults.policyLinks.privacy), cookies: link(links.cookies, defaults.policyLinks.cookies), accessibility: link(links.accessibility, defaults.policyLinks.accessibility), warrantyPdf: link(links.warrantyPdf, defaults.policyLinks.warrantyPdf) },
  };
}
function json(body: Record<string, unknown>, status = 200): Response { return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }); }
function org(claims: WorkerAuthClaims): string | null { const value = claims.organization_id ?? claims.org_id; return typeof value === "string" && value.trim() ? value.trim() : null; }
function allowed(claims: WorkerAuthClaims, write: boolean): boolean { const permissions = Array.isArray(claims.permissions) ? claims.permissions : []; const needed = write ? "settings:write" : "settings:read"; return claims.role === "owner" || claims.role === "admin" || permissions.some((value) => value === "*" || value === needed); }

export async function handleAdminRuntimeSettingsRequest(request: Request, database: WorkerDatabaseClient, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "PUT") return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.CMS_ADMIN_JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  if (!claims) return json({ error: "unauthorized" }, 401);
  if (!allowed(claims, request.method === "PUT")) return json({ error: "forbidden" }, 403);
  const organizationId = org(claims); if (!organizationId) return json({ error: "organization_claim_required" }, 403);
  if (request.method === "GET") { const result = await database.query<{ payload: unknown }>("SELECT payload FROM public.platform_runtime_settings WHERE organization_id=$1 LIMIT 1", [organizationId]); return json({ data: merge(result.rows[0]?.payload) }); }
  const key = request.headers.get("Idempotency-Key")?.trim(); if (!key) return json({ error: "idempotency_key_required" }, 400);
  let payload: Settings; try { const body = await request.json() as unknown; if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_runtime_settings_payload" }, 400); payload = merge(body); } catch { return json({ error: "invalid_json" }, 400); }
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify({ organizationId, payload }))))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return (await executeIdempotently(new HyperdriveIdempotencyStore(database), `runtime-settings:${organizationId}:${key}`, hash, async () => { await database.query("INSERT INTO public.platform_runtime_settings (organization_id,payload,updated_by,updated_at) VALUES ($1,$2::jsonb,$3,now()) ON CONFLICT (organization_id) DO UPDATE SET payload=EXCLUDED.payload,updated_by=EXCLUDED.updated_by,updated_at=now()", [organizationId, JSON.stringify(payload), claims.sub]); return json({ data: payload }); })).response;
}
