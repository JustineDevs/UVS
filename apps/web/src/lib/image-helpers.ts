export function shouldUnoptimizeImage(src: string | null | undefined): boolean {
  const trimmed = src?.trim();
  if (!trimmed) return false;
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("//")) {
    return false;
  }

  try {
    const url = new URL(
      trimmed.startsWith("//") ? `https:${trimmed}` : trimmed,
    );
    const hostname = url.hostname.toLowerCase();
    return (
      (hostname === "fbcdn.net" || hostname.endsWith(".fbcdn.net")) ||
      (hostname === "facebook.com" || hostname.endsWith(".facebook.com")) ||
      hostname.endsWith(".supabase.co")
    );
  } catch {
    return false;
  }
}

export function isKnownUnavailableExternalImage(
  src: string | null | undefined,
): boolean {
  const trimmed = src?.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(
      trimmed.startsWith("//") ? `https:${trimmed}` : trimmed,
    );
    const hostname = url.hostname.toLowerCase();
    return (
      // Pancake's checked-in reference fixture points at a permanently
      // missing legacy image. Keep it out of the browser request path until
      // the upstream catalog data is corrected.
      (hostname === "statics.pancake.vn" &&
        url.pathname === "/user-content.pancake.vn/2021/8/5/fccd6.jpg") ||
      // This Supabase project was decommissioned; catalog rows from the old
      // dataset can still reference its public storage URLs.
      hostname === "gvsyfyaqxfrunoghgqiq.supabase.co" ||
      hostname === "fbcdn.net" || hostname.endsWith(".fbcdn.net")
    );
  } catch {
    return false;
  }
}
