import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { buildCmsInvalidationRevalidationPlan } from "./commerce-invalidation-plan";

export const CMS_WEBHOOK_BODY_LIMIT = 64 * 1024;
const CMS_WEBHOOK_EVENT_TYPES = ["content.publish", "content.unpublish", "content.archive"] as const;
type CmsWebhookEventType = (typeof CMS_WEBHOOK_EVENT_TYPES)[number];

export type CmsWebhookEvent = {
  eventId: string;
  eventType: CmsWebhookEventType;
  payloadHash: string;
  paths: string[];
  tags: string[];
};

function boundedString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
}

function boundedPaths(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap((item) => {
    const path = boundedString(item, 500);
    return path?.startsWith("/") && !path.startsWith("//") ? [path] : [];
  }))].slice(0, 100);
}

function payloadPath(payload: Record<string, unknown>): string | null {
  const entry = payload.entry && typeof payload.entry === "object" ? payload.entry as Record<string, unknown> : null;
  const slug = boundedString(payload.slug, 300) ?? boundedString(entry?.slug, 300);
  if (!slug) return null;
  if (slug === "/") return "/";
  const kind = boundedString(payload.kind, 40) ?? boundedString(payload.content_type, 40) ?? boundedString(entry?.kind, 40) ?? boundedString(entry?.content_type, 40);
  const isBlog = kind === "blog" || kind === "post" || kind === "article";
  const normalized = slug.startsWith("/")
    ? slug
    : isBlog ? `/blog/${slug}` : `/p/${slug}`;
  return normalized.startsWith("//") ? null : normalized;
}

export function verifyCmsWebhookSignature(body: string, signature: string | null, secret: string | undefined): boolean {
  const configured = secret?.trim();
  const provided = signature?.trim().replace(/^sha256=/i, "");
  if (!configured || !provided || !/^[a-f0-9]{64}$/i.test(provided)) return false;
  const expected = createHmac("sha256", configured).update(body).digest("hex");
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(provided, "hex"));
}

export function parseCmsWebhook(body: string): CmsWebhookEvent | null {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const payload = raw as Record<string, unknown>;
  const eventId = boundedString(payload.event_id ?? payload.id, 200);
  const eventType = boundedString(payload.event_type ?? payload.type, 80);
  if (!eventId || !CMS_WEBHOOK_EVENT_TYPES.includes(eventType as CmsWebhookEventType)) return null;
  const basePlan = buildCmsInvalidationRevalidationPlan();
  const paths = [...new Set([...basePlan.paths, ...boundedPaths(payload.paths), ...(payloadPath(payload) ? [payloadPath(payload)!] : [])])].slice(0, 100);
  return {
    eventId,
    eventType: eventType as CmsWebhookEventType,
    payloadHash: createHash("sha256").update(body).digest("hex"),
    paths,
    tags: basePlan.tags,
  };
}
