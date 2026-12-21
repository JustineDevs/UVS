/**
 * Normalize pasted or catalog-stored URLs so `<img>` / `<video>` and preview logic get stable absolute URLs.
 */

export function normalizeCatalogAssetUrl(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  try {
    if (t.startsWith("//")) return new URL(`https:${t}`).href;
    return new URL(t).href;
  } catch {
    return t;
  }
}
