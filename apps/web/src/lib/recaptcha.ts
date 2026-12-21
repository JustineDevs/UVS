import type { NextRequest } from "next/server";
import { readResponseJson } from "./read-response-json";

const MINIMUM_SCORE = 0.3;

export function isLocalRecaptchaBypassEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    (process.env.AUTH_DISABLE === "true" ||
      process.env.AUTH_DISABLED === "true" ||
      process.env.NEXT_PUBLIC_AUTH_DISABLE === "true" ||
      process.env.NEXT_PUBLIC_AUTH_DISABLED === "true")
  );
}

export function isRecaptchaConfigured(): boolean {
  if (isLocalRecaptchaBypassEnabled()) return true;
  return Boolean(
    process.env.RECAPTCHA_SECRET_KEY?.trim() &&
      process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim(),
  );
}

export async function verifyRecaptchaAction(
  _req: NextRequest | Request,
  token: unknown,
  action: string,
): Promise<boolean> {
  if (isLocalRecaptchaBypassEnabled()) return true;
  const secret = process.env.RECAPTCHA_SECRET_KEY?.trim();
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim();
  if (!secret || !siteKey || typeof token !== "string" || token.length < 20 || token.length > 4096) {
    return false;
  }
  const response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token }),
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return false;
  const assessment = await readResponseJson<
    { success?: boolean; action?: string; score?: number } | null
  >(response, null);
  return Boolean(
    assessment?.success &&
      assessment.action?.toLowerCase() === action.toLowerCase() &&
      Number(assessment.score ?? 0) >= MINIMUM_SCORE,
  );
}
