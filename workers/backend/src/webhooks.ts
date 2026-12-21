import type { WorkerDatabaseClient } from "./database.ts";
import { createCommerceJob, enqueueCommerceJob, type WorkerQueue } from "./queue.ts";
import { mapPancakeOrderStatus } from "./pancake-order-projection.ts";

const encoder = new TextEncoder();

export type WorkerWebhookEnv = { PANCAKE_POS_API_KEY?: string; DEFAULT_ORGANIZATION_ID?: string; COMMERCE_QUEUE?: WorkerQueue };
export type WebhookProvider = "pancake";
export type QueuedWebhookProvider = WebhookProvider;
export type QueuedWebhookPayload = { provider: WebhookProvider; rawBody: string; headers: Record<string, string> };

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function recordAt(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function stringField(record: Record<string, unknown> | null, ...keys: string[]): string | null {
  for (const key of keys) { const value = record?.[key]; if (typeof value === "string" && value.trim()) return value.trim(); }
  return null;
}
function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}
export function verifyExactWebhookToken(received: string | null, expected: string): boolean {
  if (!received || !expected) return false;
  return constantTimeEqual(encoder.encode(received), encoder.encode(expected));
}
function eventId(body: unknown): string | null { return stringField(recordAt(body), "id", "event_id", "eventId", "order_id", "product_id"); }
function eventType(body: unknown): string | null { return stringField(recordAt(body), "type", "event_type", "event", "status")?.toLowerCase() ?? null; }
function pancakeOrderUpdate(body: unknown): { shopId: string; orderId: string; status: number; updatedAt: string | null } | null {
  const root = recordAt(body);
  const data = recordAt(root?.data) ?? root;
  const order = recordAt(data?.order) ?? data;
  const shopId = stringField(order, "shop_id", "shopId") ?? stringField(root, "shop_id", "shopId");
  const orderId = stringField(order, "order_id", "orderId", "id") ?? stringField(root, "order_id", "orderId");
  const rawStatus = order?.status ?? root?.status;
  const status = typeof rawStatus === "number" && Number.isInteger(rawStatus)
    ? rawStatus
    : typeof rawStatus === "string" && /^\d+$/.test(rawStatus.trim())
      ? Number(rawStatus)
      : null;
  const updatedAt = stringField(order, "updated_at", "updatedAt") ?? stringField(root, "updated_at", "updatedAt");
  return shopId && orderId && status !== null ? { shopId, orderId, status, updatedAt } : null;
}
function webhookToken(request: Request): string | null {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.headers.get("x-callback-token") ?? request.headers.get("x-webhook-token") ?? request.headers.get("x-signature");
}
function verifyPancakeWebhook(request: Request, body: unknown, env: WorkerWebhookEnv): boolean { return Boolean(body) && verifyExactWebhookToken(webhookToken(request), env.PANCAKE_POS_API_KEY ?? ""); }
async function sha256Hex(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function queuedWebhookHeaders(request: Request): Record<string, string> {
  return Object.fromEntries(["authorization", "x-callback-token", "x-webhook-token", "x-signature"].flatMap((name) => { const value = request.headers.get(name); return value ? [[name, value]] : []; }));
}
export async function handleWorkerWebhookRequest(request: Request, database: WorkerDatabaseClient, provider: WebhookProvider, env: WorkerWebhookEnv): Promise<Response> {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const rawBody = await request.text();
  let body: unknown;
  try { body = JSON.parse(rawBody); } catch { return json({ error: "invalid_json" }, 400); }
  if (provider !== "pancake" || !verifyPancakeWebhook(request, body, env)) return json({ error: "invalid_webhook_signature" }, 401);
  const id = eventId(body);
  if (!id) return json({ error: "webhook_event_id_required" }, 400);
  const result = await database.query<{ inserted: boolean }>(
    `INSERT INTO public.payment_webhook_events (organization_id, provider, event_id, event_type, payload_hash, payload, received_at, status)
     VALUES ($1, 'pancake', $2, $3, $4, $5::jsonb, now(), 'received')
     ON CONFLICT (provider, event_id) DO NOTHING RETURNING true AS inserted`,
    [env.DEFAULT_ORGANIZATION_ID?.trim() || null, id, eventType(body), await sha256Hex(rawBody), rawBody],
  );
  const update = pancakeOrderUpdate(body);
  const organizationId = env.DEFAULT_ORGANIZATION_ID?.trim();
  if (organizationId && update) {
    const state = mapPancakeOrderStatus(update.status, "cod");
    await database.query(
      `UPDATE public.pancake_order_read_projection
          SET pancake_status=$4,pancake_status_name=$5,storefront_status=$6,payment_status=$7,fulfillment_status=$8,source_updated_at=$9::timestamptz,updated_at=now()
        WHERE organization_id=$1 AND shop_id=$2 AND external_order_id=$3
          AND (source_updated_at IS NULL OR ($9::timestamptz IS NOT NULL AND source_updated_at <= $9::timestamptz))`,
      [organizationId, update.shopId, update.orderId, update.status, `Pancake status ${update.status}`, state.storefrontStatus, state.paymentStatus, state.fulfillmentStatus, update.updatedAt],
    );
  }
  return json({ accepted: true, duplicate: result.rows.length === 0, provider, event_id: id }, 202);
}
export async function enqueueWorkerWebhookRequest(request: Request, provider: WebhookProvider, env: WorkerWebhookEnv): Promise<Response> {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!env.COMMERCE_QUEUE) return json({ error: "webhook_queue_unavailable" }, 503);
  const rawBody = await request.text();
  let body: unknown;
  try { body = JSON.parse(rawBody); } catch { return json({ error: "invalid_json" }, 400); }
  if (provider !== "pancake" || !verifyPancakeWebhook(request, body, env)) return json({ error: "invalid_webhook_signature" }, 401);
  const id = eventId(body);
  if (!id) return json({ error: "webhook_event_id_required" }, 400);
  await enqueueCommerceJob(env.COMMERCE_QUEUE, createCommerceJob<QueuedWebhookPayload>("webhook-persistence", { provider: "pancake", rawBody, headers: queuedWebhookHeaders(request) }));
  return json({ accepted: true, queued: true, provider: "pancake", event_id: id }, 202);
}
