const LOCAL_AUTH_FLAG_NAMES = [
  "AUTH_DISABLED",
  "AUTH_DISABLE",
  "NEXT_PUBLIC_AUTH_DISABLED",
  "NEXT_PUBLIC_AUTH_DISABLE",
] as const;

/**
 * Development-only auth bypass shared by route middleware and page guards.
 * Production must never treat a public or stale bypass flag as authority.
 */
export function isLocalAuthBypassEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NODE_ENV === "production") return false;
  return LOCAL_AUTH_FLAG_NAMES.some((name) => env[name] === "true");
}
