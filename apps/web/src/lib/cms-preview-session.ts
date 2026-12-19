import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const CMS_PREVIEW_SESSION_COOKIE = "uvs_cms_preview";
export const CMS_PREVIEW_SESSION_TTL_SECONDS = 15 * 60;

type PreviewSessionPayload = {
  slug: string;
  locale: string;
  token: string;
  kind: "page" | "blog";
  organizationId: string;
  exp: number;
};

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function secret(): string | null {
  return process.env.CMS_PREVIEW_SESSION_SECRET?.trim() || null;
}

function encryptionKey(configured: string): Buffer {
  return createHash("sha256").update(configured).digest();
}

/** The CMS tenant binding shared by preview and public delivery topology. */
export function cmsPreviewOrganizationId(): string | null {
  return process.env.CMS_ORGANIZATION_ID?.trim() || process.env.DEFAULT_ORGANIZATION_ID?.trim() || null;
}

export function createCmsPreviewSession(input: Omit<PreviewSessionPayload, "exp">, now = Math.floor(Date.now() / 1000)): string | null {
  const configured = secret();
  if (!configured) return null;
  const payload = encode({ ...input, exp: now + CMS_PREVIEW_SESSION_TTL_SECONDS });
  const signature = createHmac("sha256", configured).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

/**
 * Creates an encrypted transfer ticket for a cross-origin Preview iframe.
 * Unlike the HttpOnly session cookie, this value is visible to the editor
 * browser, so the draft token must not remain readable inside it.
 */
export function createCmsPreviewBootstrap(input: Omit<PreviewSessionPayload, "exp">, now = Math.floor(Date.now() / 1000)): string | null {
  const configured = secret();
  const session = createCmsPreviewSession(input, now);
  if (!configured || !session) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(configured), iv);
  const ciphertext = Buffer.concat([cipher.update(session, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64url");
}

export function readCmsPreviewBootstrap(value: string | undefined, expectedSlug: string, now = Math.floor(Date.now() / 1000)): Omit<PreviewSessionPayload, "exp"> | null {
  const configured = secret();
  if (!configured || !value || value.length > 4096) return null;
  try {
    const packed = Buffer.from(value, "base64url");
    if (packed.length < 28) return null;
    const iv = packed.subarray(0, 12);
    const tag = packed.subarray(12, 28);
    const ciphertext = packed.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(configured), iv);
    decipher.setAuthTag(tag);
    const session = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    return readCmsPreviewSession(session, expectedSlug, now);
  } catch {
    return null;
  }
}

export function readCmsPreviewSession(value: string | undefined, expectedSlug: string, now = Math.floor(Date.now() / 1000)): Omit<PreviewSessionPayload, "exp"> | null {
  const configured = secret();
  if (!configured || !value) return null;
  const [payloadPart, signature] = value.split(".");
  if (!payloadPart || !signature || signature.length !== 43) return null;
  const expected = createHmac("sha256", configured).update(payloadPart).digest("base64url");
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as Partial<PreviewSessionPayload>;
    const exp = parsed.exp;
    if (typeof exp !== "number" || !Number.isSafeInteger(exp) || exp <= now) return null;
    if (parsed.slug !== expectedSlug || typeof parsed.locale !== "string" || typeof parsed.token !== "string" || typeof parsed.organizationId !== "string") return null;
    const kind = parsed.kind === "blog" ? "blog" : "page";
    return { slug: parsed.slug, locale: parsed.locale, token: parsed.token, kind, organizationId: parsed.organizationId };
  } catch {
    return null;
  }
}
