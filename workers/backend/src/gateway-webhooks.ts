import type { WorkerDatabaseClient } from "./database.ts";

export type GatewayWebhookEvent = {
  eventId: string;
  type: "authorized" | "captured" | "settled" | "failed" | "cancelled" | "refunded";
  paymentReference: string;
  amountMinor: number | null;
  currency: string | null;
  occurredAt: string | null;
  metadata?: Record<string, unknown>;
};

export type GatewayWebhookAdapter = {
  provider: string;
  verify(request: Request, rawBody: string): Promise<boolean>;
  parse(rawBody: string): GatewayWebhookEvent | null;
};

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Provider-neutral gateway webhook boundary. Provider adapters own signature
 * verification and payload mapping; this function owns replay protection and
 * the atomic database transition.
 */
export async function handleGatewayWebhookRequest(
  request: Request,
  database: Pick<WorkerDatabaseClient, "query">,
  organizationId: string,
  adapter: GatewayWebhookAdapter,
): Promise<Response> {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const rawBody = await request.text();
  if (!(await adapter.verify(request, rawBody))) return json({ error: "invalid_webhook_signature" }, 401);
  const event = adapter.parse(rawBody);
  if (!event?.eventId || !event.paymentReference || !event.type) return json({ error: "invalid_gateway_webhook" }, 400);

  const payloadHash = await sha256Hex(rawBody);
  const inserted = await database.query<{ inserted: boolean }>(
      `INSERT INTO public.payment_webhook_events
       (organization_id,provider,event_id,event_type,payload_hash,payload,received_at,status)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,now(),'received')
       ON CONFLICT (provider,event_id) DO NOTHING
       RETURNING true AS inserted`,
    [organizationId, adapter.provider, event.eventId, event.type, payloadHash, rawBody],
  );
  if (inserted.rows.length === 0) {
    const existing = await database.query<{ payload_hash: string | null }>(
      `SELECT payload_hash
         FROM public.payment_webhook_events
        WHERE organization_id=$1 AND provider=$2 AND event_id=$3
        LIMIT 1`,
      [organizationId, adapter.provider, event.eventId],
    );
    const storedPayloadHash = existing.rows[0]?.payload_hash?.trim().toLowerCase();
    if (!storedPayloadHash) {
      return json({ error: "webhook_event_not_found", provider: adapter.provider, event_id: event.eventId }, 503);
    }
    if (storedPayloadHash !== payloadHash) {
      return json({ error: "webhook_event_payload_conflict", provider: adapter.provider, event_id: event.eventId }, 409);
    }
    const retried = await database.query<{ retried: boolean }>(
      `UPDATE public.payment_webhook_events
       SET status='received',processed_at=NULL,processing_error=NULL,received_at=now()
       WHERE organization_id=$1 AND provider=$2 AND event_id=$3
         AND (status='failed' OR (status='received' AND processed_at IS NULL AND received_at < now() - interval '5 minutes'))
       RETURNING true AS retried`,
      [organizationId, adapter.provider, event.eventId],
    );
    if (retried.rows.length === 0) {
      return json({ accepted: true, duplicate: true, provider: adapter.provider, event_id: event.eventId }, 202);
    }
  }

  try {
    const result = await database.query<{ result: Record<string, unknown> }>(
      `SELECT public.record_gateway_payment_event($1,$2,$3,$4,$5,$6,$7::jsonb) AS result`,
      [
        organizationId,
        event.paymentReference,
        event.type,
        event.amountMinor,
        event.currency,
        `${adapter.provider}:${event.eventId}`,
        JSON.stringify({ ...(event.metadata ?? {}), occurred_at: event.occurredAt, provider: adapter.provider }),
      ],
    );
    await database.query(
      `UPDATE public.payment_webhook_events
       SET processed_at=now(),status=$2,correlation_id=($3::jsonb->>'payment_attempt_id')::uuid
       WHERE organization_id=$1 AND provider=$4 AND event_id=$5`,
      [organizationId, result.rows[0]?.result?.handled === false ? "unmatched" : "processed", JSON.stringify(result.rows[0]?.result ?? {}), adapter.provider, event.eventId],
    );
    return json({ accepted: true, duplicate: false, provider: adapter.provider, event_id: event.eventId, result: result.rows[0]?.result ?? null }, 202);
  } catch (error) {
    await database.query(
      `UPDATE public.payment_webhook_events
       SET status='failed',processing_error=$2
       WHERE organization_id=$1 AND provider=$3 AND event_id=$4`,
      [organizationId, (error instanceof Error ? error.message : "gateway_webhook_processing_failed").slice(0, 2_000), adapter.provider, event.eventId],
    );
    throw error;
  }
}
