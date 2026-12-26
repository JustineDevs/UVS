import { tryCreateSupabaseClient } from "@universal-music-store/platform-data";
import { revalidatePath, revalidateTag } from "next/cache";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";
import { CMS_WEBHOOK_BODY_LIMIT, parseCmsWebhook, verifyCmsWebhookSignature } from "@/lib/cms-webhook-policy";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const parsed = await readBoundedRequestBody(request, CMS_WEBHOOK_BODY_LIMIT);
  if (parsed.tooLarge) return Response.json({ error: "payload_too_large" }, { status: 413 });
  const body = parsed.body;
  if (!verifyCmsWebhookSignature(body, request.headers.get("x-cms-signature"), process.env.CMS_WEBHOOK_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const event = parseCmsWebhook(body);
  if (!event) return Response.json({ error: "invalid_cms_event" }, { status: 400 });

  const supabase = tryCreateSupabaseClient();
  if (!supabase) return Response.json({ error: "webhook_storage_unavailable" }, { status: 503 });
  const { error } = await supabase.from("cms_revalidation_events").insert({
    event_id: event.eventId,
    event_type: event.eventType,
    payload_hash: event.payloadHash,
  });
  if (error) {
    if (error.code === "23505") {
      const existing = await supabase.from("cms_revalidation_events").select("payload_hash").eq("event_id", event.eventId).maybeSingle();
      if (existing.data?.payload_hash !== event.payloadHash) return Response.json({ error: "event_id_payload_mismatch" }, { status: 409 });
      return Response.json({ ok: true, duplicate: true, eventId: event.eventId });
    }
    return Response.json({ error: "webhook_storage_failed" }, { status: 503 });
  }

  for (const tag of event.tags) revalidateTag(tag, "max");
  for (const path of event.paths) revalidatePath(path);
  await supabase.from("cms_revalidation_events").update({ processed_at: new Date().toISOString() }).eq("event_id", event.eventId);
  return Response.json({ ok: true, duplicate: false, eventId: event.eventId, paths: event.paths, tags: event.tags });
}
