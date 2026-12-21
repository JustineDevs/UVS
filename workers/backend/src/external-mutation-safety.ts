export type ExternalMutationProvider = "pancake" | "hitpay" | "resend";

export type ExternalMutationSafetyEnv = {
  APP_ENV?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  UVS_STRESS_ALLOW_EXTERNAL_MUTATION?: string;
  UVS_STRESS_SANDBOX_ORGANIZATION_ID?: string;
  UVS_STRESS_SANDBOX_SHOP_ID?: string;
  UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED?: string;
  UVS_STRESS_SANDBOX_PERMIT?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  PANCAKE_SHOP_ID?: string;
  PANCAKE_POS_API_URL?: string;
  HITPAY_API_BASE_URL?: string;
};

export class ExternalMutationBlockedError extends Error {
  readonly code = "external_mutation_blocked";
  readonly provider: ExternalMutationProvider;
  constructor(provider: ExternalMutationProvider, reason: string) {
    super(`external_mutation_blocked:${provider}:${reason}`);
    this.name = "ExternalMutationBlockedError";
    this.provider = provider;
  }
}

function truthy(value: string | undefined): boolean {
  return ["1", "true", "yes"].includes((value ?? "").trim().toLowerCase());
}

function normalized(value: string | undefined): string {
  return value?.trim() ?? "";
}

type SandboxPermit = {
  version: 1;
  organizationId: string;
  shopId: string;
  paymentMode: "sandbox";
  logisticsMode: "held" | "sandbox";
  fulfillmentEnabled: false;
  orderPrefix: "UVS-TEST-";
  maxOrders: 1;
  expiresAt: string;
};

function parseSandboxPermit(value: string | undefined): SandboxPermit | null {
  if (!value?.trim()) return null;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (parsed.version !== 1 || typeof parsed.organizationId !== "string" || typeof parsed.shopId !== "string" || parsed.paymentMode !== "sandbox" || (parsed.logisticsMode !== "held" && parsed.logisticsMode !== "sandbox") || parsed.fulfillmentEnabled !== false || parsed.orderPrefix !== "UVS-TEST-" || parsed.maxOrders !== 1 || typeof parsed.expiresAt !== "string") return null;
    const expiresAt = Date.parse(parsed.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + 24 * 60 * 60 * 1000) return null;
    return parsed as unknown as SandboxPermit;
  } catch {
    return null;
  }
}

export function sandboxOrderPrefix(env: ExternalMutationSafetyEnv): string | null {
  if (normalized(env.UVS_STRESS_PROFILE).toLowerCase() !== "sandbox-mutation") return null;
  return parseSandboxPermit(env.UVS_STRESS_SANDBOX_PERMIT)?.orderPrefix ?? null;
}

/** External writes are production-only or explicitly sandbox-scoped. */
const PREVIEW_PANCAKE_SHOP_ID = "1943092442";
const PRODUCTION_PANCAKE_SHOP_ID = "430189493";
const PRODUCTION_ORGANIZATION_ID = "uvs-production";
const PANCAKE_POS_ORIGIN = "https://pos.pages.fm";
const LIVE_HITPAY_ORIGIN = "https://api.hit-pay.com";
const SANDBOX_HITPAY_ORIGIN = "https://api.sandbox.hit-pay.com";

function normalizedOrigin(value: string | undefined, fallback: string): string | null {
  try {
    return new URL(normalized(value) || fallback).origin.toLowerCase();
  } catch {
    return null;
  }
}

export function externalMutationBlockReason(env: ExternalMutationSafetyEnv, provider: ExternalMutationProvider = "pancake"): string | null {
  const appEnv = normalized(env.APP_ENV).toLowerCase();
  const profile = normalized(env.UVS_STRESS_PROFILE).toLowerCase();
  const isLocal = normalized(env.UVS_E2E_LOCAL) === "1" || appEnv === "dev" || appEnv === "development";
  if (!isLocal && appEnv !== "production") return "runtime_environment_missing_or_unknown";
  if (appEnv === "production") {
    if (truthy(env.UVS_E2E_LOCAL)) return "local_runtime_flag_forbidden_in_production";
    if (profile) return "stress_profile_cannot_write_production";
    if (provider === "pancake" && (normalized(env.DEFAULT_ORGANIZATION_ID) !== PRODUCTION_ORGANIZATION_ID || normalized(env.PANCAKE_SHOP_ID) !== PRODUCTION_PANCAKE_SHOP_ID)) return "production_runtime_identity_mismatch";
    if (provider === "pancake" && normalizedOrigin(env.PANCAKE_POS_API_URL, PANCAKE_POS_ORIGIN) !== PANCAKE_POS_ORIGIN) return "production_pancake_endpoint_mismatch";
    if (provider === "hitpay" && normalizedOrigin(env.HITPAY_API_BASE_URL, LIVE_HITPAY_ORIGIN) !== LIVE_HITPAY_ORIGIN) return "production_hitpay_endpoint_mismatch";
    return null;
  }
  if (normalized(env.DEFAULT_ORGANIZATION_ID) === PRODUCTION_ORGANIZATION_ID || normalized(env.PANCAKE_SHOP_ID) === PRODUCTION_PANCAKE_SHOP_ID) {
    return "production_target_forbidden_from_local_runtime";
  }
  if (profile !== "sandbox-mutation") return "local_runtime_requires_sandbox_mutation_profile";
  if (!truthy(env.UVS_STRESS_ALLOW_EXTERNAL_MUTATION)) return "external_mutation_opt_in_missing";
  const sandboxOrganization = normalized(env.UVS_STRESS_SANDBOX_ORGANIZATION_ID);
  const runtimeOrganization = normalized(env.DEFAULT_ORGANIZATION_ID);
  if (!sandboxOrganization) return "sandbox_organization_missing";
  if (!runtimeOrganization || runtimeOrganization !== sandboxOrganization) return "sandbox_organization_mismatch";
  const sandboxShop = normalized(env.UVS_STRESS_SANDBOX_SHOP_ID);
  const runtimeShop = normalized(env.PANCAKE_SHOP_ID);
  if (!sandboxShop) return "sandbox_shop_missing";
  if (!runtimeShop || runtimeShop !== sandboxShop) return "sandbox_shop_mismatch";
  if (!truthy(env.UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED)) return "logistics_sandbox_not_verified";
  const permit = parseSandboxPermit(env.UVS_STRESS_SANDBOX_PERMIT);
  if (!permit) return "sandbox_permit_missing_or_invalid";
  if (permit.organizationId.trim() !== runtimeOrganization) return "sandbox_permit_organization_mismatch";
  if (permit.shopId.trim() !== runtimeShop) return "sandbox_permit_shop_mismatch";
  if (provider === "hitpay" && normalizedOrigin(env.HITPAY_API_BASE_URL, LIVE_HITPAY_ORIGIN) !== SANDBOX_HITPAY_ORIGIN) return "sandbox_hitpay_endpoint_required";
  return null;
}

export function assertExternalMutationAllowed(env: ExternalMutationSafetyEnv, provider: ExternalMutationProvider): void {
  const appEnv = normalized(env.APP_ENV).toLowerCase();
  const configuredShop = normalized(env.PANCAKE_SHOP_ID);
  const configuredOrganization = normalized(env.DEFAULT_ORGANIZATION_ID);
  if (appEnv === "production" && provider === "pancake" && configuredShop === PREVIEW_PANCAKE_SHOP_ID) {
    throw new ExternalMutationBlockedError(provider, "preview_shop_forbidden_in_production");
  }
  if (appEnv === "production" && provider === "pancake" && (configuredOrganization !== PRODUCTION_ORGANIZATION_ID || configuredShop !== PRODUCTION_PANCAKE_SHOP_ID)) {
    throw new ExternalMutationBlockedError(provider, "production_runtime_identity_mismatch");
  }
  const reason = externalMutationBlockReason(env, provider);
  if (reason) throw new ExternalMutationBlockedError(provider, reason);
}
