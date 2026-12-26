import { generateCartRecoveryCapability } from "@/lib/platform";

export function buildCartRecoveryUrl(baseUrl: string, cartId: string): string | null {
  const id = cartId.trim();
  const token = generateCartRecoveryCapability(id);
  if (!id || !token) return null;
  return `${baseUrl.replace(/\/$/, "")}/checkout?token=${encodeURIComponent(token)}`;
}
