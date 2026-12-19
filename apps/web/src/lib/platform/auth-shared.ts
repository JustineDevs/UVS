/** Shared, framework-neutral authentication helpers for the storefront and admin. */

export function extractSessionEmail(
  session: { user?: { email?: string | null } } | null,
): string | null {
  const email = session?.user?.email?.trim().toLowerCase();
  return email && email.includes("@") ? email : null;
}
