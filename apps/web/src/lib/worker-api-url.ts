/**
 * Normalize the Worker base URL at the application boundary.
 *
 * Keeping this policy in one place prevents each server helper from inventing
 * slightly different handling for blank, malformed, or slash-terminated
 * API_URL values.
 */
export function normalizeWorkerApiBaseUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return raw;
  } catch {
    return null;
  }
}

const CANONICAL_PREVIEW_WORKER_URL =
  "https://uvs-backend-preview.pcg0255.workers.dev";

function isVercelPreview(env: Record<string, string | undefined>): boolean {
  return env.VERCEL_ENV === "preview";
}

/**
 * Preview must remain attached to the single sandbox Worker. A stale Vercel
 * Preview variables can otherwise point the storefront at a retired or
 * unrelated Worker and make every cart reconciliation fail even when the
 * canonical Worker is healthy.
 *
 * The fallback is deliberately limited to Vercel Preview. Production and
 * local environments still require their explicit API_URL configuration.
 */
export function workerApiBaseUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  const configured = normalizeWorkerApiBaseUrl(env.API_URL);
  return isVercelPreview(env) ? CANONICAL_PREVIEW_WORKER_URL : configured;
}

export function workerApiUrl(
  path: string,
  env: Record<string, string | undefined> = process.env
): string | null {
  const base = workerApiBaseUrl(env);
  if (!base) return null;
  return `${base}/${path.replace(/^\/+/, "")}`;
}
