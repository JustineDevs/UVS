export type PancakeEnvironmentConfig = {
  APP_ENV?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  PANCAKE_SHOP_ID?: string;
};

const PREVIEW_ORGANIZATION_ID = "uvs-preview";
const PREVIEW_SHOP_ID = "1943092442";
const PRODUCTION_ORGANIZATION_ID = "uvs-production";
const PRODUCTION_SHOP_ID = "430189493";

function expectedEnvironment(appEnv: string | undefined): { organizationId: string; shopId: string } | null {
  const normalized = appEnv?.trim().toLowerCase();
  if (normalized === "dev" || normalized === "development") return { organizationId: PREVIEW_ORGANIZATION_ID, shopId: PREVIEW_SHOP_ID };
  if (normalized === "production") return { organizationId: PRODUCTION_ORGANIZATION_ID, shopId: PRODUCTION_SHOP_ID };
  return null;
}

export function configuredPancakeShopId(env: PancakeEnvironmentConfig): string | null {
  const value = env.PANCAKE_SHOP_ID?.trim();
  return value ? value : null;
}

export function assertPancakeOrganization(
  env: PancakeEnvironmentConfig,
  requestedOrganizationId: string | undefined | null,
): { ok: true; organizationId: string } | { ok: false; code: "pancake_organization_not_allowed" | "pancake_organization_environment_mismatch" } {
  const organizationId = requestedOrganizationId?.trim();
  if (!organizationId) return { ok: false, code: "pancake_organization_not_allowed" };
  const expected = expectedEnvironment(env.APP_ENV);
  if (expected && organizationId !== expected.organizationId) return { ok: false, code: "pancake_organization_environment_mismatch" };
  if (env.DEFAULT_ORGANIZATION_ID?.trim() && organizationId !== env.DEFAULT_ORGANIZATION_ID.trim()) {
    return { ok: false, code: "pancake_organization_not_allowed" };
  }
  return { ok: true, organizationId };
}

export function assertConfiguredPancakeShop(
  env: PancakeEnvironmentConfig,
  requestedShopId: string | undefined | null,
): { ok: true; shopId: string } | { ok: false; code: "pancake_shop_not_configured" | "pancake_shop_not_allowed" | "pancake_shop_environment_mismatch" } {
  const configured = configuredPancakeShopId(env);
  if (!configured) return { ok: false, code: "pancake_shop_not_configured" };
  if (requestedShopId?.trim() !== configured) return { ok: false, code: "pancake_shop_not_allowed" };
  const expected = expectedEnvironment(env.APP_ENV);
  if (expected && (configured !== expected.shopId || (env.DEFAULT_ORGANIZATION_ID?.trim() && env.DEFAULT_ORGANIZATION_ID.trim() !== expected.organizationId))) {
    return { ok: false, code: "pancake_shop_environment_mismatch" };
  }
  return { ok: true, shopId: configured };
}
