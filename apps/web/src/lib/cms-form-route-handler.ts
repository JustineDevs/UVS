import type { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CMS_FORM_KEYS,
  getCmsFormSettings,
  insertCmsFormSubmission,
} from "@universal-music-store/platform-data";
import { cmsFormSubmissionPayloadSchema } from "@universal-music-store/validation";

import {
  createStorefrontPublishableSupabase,
  createStorefrontServiceSupabase,
} from "@/lib/storefront-supabase";
import {
  getRequestIp,
  rateLimitFixedWindow,
} from "@/lib/storefront-api-rate-limit";
import {
  finishPublicDeliveryAttempt,
  publicDeliveryIdempotencyKey,
  recordPublicDeliveryAttempt,
} from "@/lib/public-delivery";
import { parseBoundedJson } from "@/lib/bounded-request-body";

const MAX_PUBLIC_FORM_BODY_BYTES = 16 * 1024;

type ContactFormRouteDeps = {
  createPublishableSupabase?: () => SupabaseClient | null;
  createServiceSupabase?: () => SupabaseClient | null;
  getIp?: (_req: NextRequest) => string;
  rateLimit?: typeof rateLimitFixedWindow;
  insertSubmission?: typeof insertCmsFormSubmission;
  getSettings?: typeof getCmsFormSettings;
  fetchImpl?: typeof fetch;
  nowIso?: () => string;
  recordDelivery?: typeof recordPublicDeliveryAttempt;
  finishDelivery?: typeof finishPublicDeliveryAttempt;
};

const defaultDeps: Required<ContactFormRouteDeps> = {
  createPublishableSupabase: createStorefrontPublishableSupabase,
  createServiceSupabase: createStorefrontServiceSupabase,
  getIp: getRequestIp,
  rateLimit: rateLimitFixedWindow,
  insertSubmission: insertCmsFormSubmission,
  getSettings: getCmsFormSettings,
  fetchImpl: fetch,
  nowIso: () => new Date().toISOString(),
  recordDelivery: recordPublicDeliveryAttempt,
  finishDelivery: finishPublicDeliveryAttempt,
};

function pickWriteClient(deps: Required<ContactFormRouteDeps>) {
  return deps.createServiceSupabase() ?? deps.createPublishableSupabase();
}

export async function handleCmsFormSubmissionRequest(
  req: NextRequest,
  formKey: string,
  deps: ContactFormRouteDeps = {},
) {
  const merged = { ...defaultDeps, ...deps } satisfies Required<ContactFormRouteDeps>;

  const ip = merged.getIp(req);
  const rl = await merged.rateLimit(`cms-form:${ip}`, 20, 60_000);
  if (!rl.ok) {
    return Response.json(
      { error: "Too many requests", retryAfter: rl.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  if (!CMS_FORM_KEYS.includes(formKey as (typeof CMS_FORM_KEYS)[number])) {
    return Response.json({ error: "Unknown form" }, { status: 400 });
  }

  const bounded = await parseBoundedJson(req, MAX_PUBLIC_FORM_BODY_BYTES);
  if (bounded.tooLarge) {
    return Response.json({ error: "Request body too large" }, { status: 413 });
  }
  if (!bounded.valid) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  const body = bounded.value;
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }

  const payloadParsed = cmsFormSubmissionPayloadSchema.safeParse(body);
  if (!payloadParsed.success) {
    return Response.json(
      { error: "Invalid form payload", details: payloadParsed.error.flatten() },
      { status: 400 },
    );
  }

  const raw = payloadParsed.data as Record<string, unknown>;
  const trap = raw._hp ?? raw._honeypot;
  if (trap != null && String(trap).trim() !== "") {
    return Response.json({ ok: true });
  }

  const payload = { ...raw };
  delete payload._hp;
  delete payload._honeypot;

  const writeClient = pickWriteClient(merged);
  if (!writeClient) {
    return Response.json(
      { error: "Contact submissions are temporarily unavailable" },
      { status: 503 },
    );
  }

  const ipHash = createHash("sha256").update(ip).digest("hex").slice(0, 32);
  const submissionId = await merged.insertSubmission(writeClient, {
    form_key: formKey,
    payload,
    ip_hash: ipHash,
  });
  if (!submissionId) {
    return Response.json(
      {
        error:
          "We could not save your message. Please try again or use the support email and phone shown on the page.",
      },
      { status: 503 },
    );
  }

  const svc = merged.createServiceSupabase();
  if (svc) {
    const settings = await merged.getSettings(svc);
    const wh = settings?.webhook_url?.trim();
    if (wh) {
      const deliveryKey = publicDeliveryIdempotencyKey(
        "public_form_webhook",
        submissionId,
      );
      await merged.recordDelivery(svc, {
        kind: "public_form_webhook",
        aggregateId: submissionId,
        recipient: wh,
        provider: "webhook",
        idempotencyKey: deliveryKey,
      });
      const hookBody = JSON.stringify({
        event: "cms_form_submission",
        form_key: formKey,
        submission_id: submissionId,
        payload,
        created_at: merged.nowIso(),
      });
      try {
        const response = await merged.fetchImpl(wh, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: hookBody,
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          throw new Error(`Webhook returned HTTP ${response.status}`);
        }
        await merged.finishDelivery(svc, deliveryKey, { status: "sent" });
      } catch (error) {
        await merged.finishDelivery(svc, deliveryKey, {
          status: "failed",
          error: error instanceof Error ? error.message.slice(0, 500) : "Webhook delivery failed",
        });
      }
      return Response.json({ ok: true, id: submissionId, delivery: "recorded" });
    }
  }

  return Response.json({ ok: true, id: submissionId });
}
