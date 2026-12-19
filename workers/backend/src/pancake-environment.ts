export type PancakeEnvironmentConfig = {
  PANCAKE_SHOP_ID?: string;
};

export function configuredPancakeShopId(env: PancakeEnvironmentConfig): string | null {
  const value = env.PANCAKE_SHOP_ID?.trim();
  return value ? value : null;
}

export function assertConfiguredPancakeShop(
  env: PancakeEnvironmentConfig,
  requestedShopId: string | undefined | null,
): { ok: true; shopId: string } | { ok: false; code: "pancake_shop_not_configured" | "pancake_shop_not_allowed" } {
  const configured = configuredPancakeShopId(env);
  if (!configured) return { ok: false, code: "pancake_shop_not_configured" };
  if (requestedShopId?.trim() !== configured) return { ok: false, code: "pancake_shop_not_allowed" };
  return { ok: true, shopId: configured };
}
