/**
 * Accept only same-origin application paths for post-auth navigation.
 * Protocol-relative values such as //evil.example must never reach a redirect.
 */
export function isSafeInternalPath(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return false;
  }
  if (value.startsWith("/\\") || /[\u0000-\u001f\u007f]/.test(value)) {
    return false;
  }
  try {
    return new URL(value, "https://uvs.invalid").origin === "https://uvs.invalid";
  } catch {
    return false;
  }
}

export function safeInternalPath(value: unknown, fallback: string): string {
  return isSafeInternalPath(value) ? value : fallback;
}
