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

export function workerApiBaseUrl(): string | null {
  return normalizeWorkerApiBaseUrl(process.env.API_URL);
}

export function workerApiUrl(path: string): string | null {
  const base = workerApiBaseUrl();
  if (!base) return null;
  return `${base}/${path.replace(/^\/+/, "")}`;
}
