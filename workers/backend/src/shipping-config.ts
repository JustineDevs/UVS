function normalizedProvince(value: string): string {
  return value.trim().replace(/\s+/gu, " ").toLocaleLowerCase("en-US");
}

/**
 * Parse the explicitly reviewed province allowlist. A malformed list is
 * represented as null so callers can fail closed instead of silently
 * dropping empty entries or collapsing duplicate rules.
 */
export function parseShippingProvinceAllowlist(raw: string | undefined): Set<string> | null {
  if (!raw?.trim()) return null;

  const entries = raw.split(",").map((entry) => entry.trim());
  if (entries.some((entry) => !entry || entry.length > 100)) return null;

  const normalized = entries.map(normalizedProvince);
  if (new Set(normalized).size !== normalized.length) return null;
  return new Set(normalized);
}

export function hasValidShippingProvinceAllowlist(raw: string | undefined): boolean {
  return parseShippingProvinceAllowlist(raw) !== null;
}
