export type ExternalMutationProvider = "pancake" | "hitpay" | "resend";

export type ExternalMutationSafetyEnv = {
  APP_ENV?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  UVS_STRESS_ALLOW_EXTERNAL_MUTATION?: string;
  UVS_STRESS_SANDBOX_ORGANIZATION_ID?: string;
  UVS_STRESS_SANDBOX_SHOP_ID?: string;
  UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  PANCAKE_SHOP_ID?: string;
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

/** External writes are production-only or explicitly sandbox-scoped. */
export function externalMutationBlockReason(env: ExternalMutationSafetyEnv): string | null {
  const appEnv = normalized(env.APP_ENV).toLowerCase();
  const profile = normalized(env.UVS_STRESS_PROFILE).toLowerCase();
  const isLocal = normalized(env.UVS_E2E_LOCAL) === "1" || appEnv === "dev" || appEnv === "development";
  if (!isLocal && appEnv !== "production") return "runtime_environment_missing_or_unknown";
  if (appEnv === "production") {
    return profile ? "stress_profile_cannot_write_production" : null;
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
  return null;
}

export function assertExternalMutationAllowed(env: ExternalMutationSafetyEnv, provider: ExternalMutationProvider): void {
  const reason = externalMutationBlockReason(env);
  if (reason) throw new ExternalMutationBlockedError(provider, reason);
}
