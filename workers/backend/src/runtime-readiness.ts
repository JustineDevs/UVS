import { hasValidShippingProvinceAllowlist } from "./shipping-config.ts";
import { externalMutationBlockReason } from "./external-mutation-safety.ts";

export type RuntimeReadinessEnv = {
  APP_ENV?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  UVS_STRESS_ALLOW_EXTERNAL_MUTATION?: string;
  UVS_STRESS_SANDBOX_ORGANIZATION_ID?: string;
  UVS_STRESS_SANDBOX_SHOP_ID?: string;
  UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED?: string;
  UVS_STRESS_SANDBOX_PERMIT?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  PANCAKE_ORDER_CREATION_ENABLED?: string;
  PAYMENT_QRPH_ENABLED?: string;
  PAYMENT_CARD_ENABLED?: string;
  AUTH_SECRET?: string;
  CMS_ADMIN_JWT_SECRET?: string;
  CRON_SECRET?: string;
  HITPAY_API_KEY?: string;
  HITPAY_SALT?: string;
  INTERNAL_API_KEY?: string;
  JWT_SECRET?: string;
  PANCAKE_POS_API_KEY?: string;
  PANCAKE_SHOP_ID?: string;
  PANCAKE_POS_API_URL?: string;
  PANCAKE_SHIPPING_ALLOWED_PROVINCES?: string;
  PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_URL?: string;
  CHANNEL_TENANT_KEY?: string;
  CHANNEL_WEBHOOK_SECRET?: string;
};

function enabled(value: string | undefined): boolean {
  return value === undefined || value.trim().toLowerCase() === "true";
}

/**
 * Returns only configuration names, never secret values. Local simulated mode
 * deliberately skips this production dependency gate.
 */
export function missingRuntimeSecrets(env: RuntimeReadinessEnv): string[] {
  const appEnv = env.APP_ENV?.trim().toLowerCase();
  const localSimulation = env.UVS_E2E_LOCAL?.trim() === "1" && env.UVS_STRESS_PROFILE?.trim().toLowerCase() === "local-simulated";
  const deployedWorker = (appEnv === "dev" || appEnv === "production") && !localSimulation;
  const missing: string[] = [];
  if (deployedWorker) {
    for (const name of ["DEFAULT_ORGANIZATION_ID", "PANCAKE_SHOP_ID", "PANCAKE_POS_API_URL"]) {
      if (!env[name as keyof RuntimeReadinessEnv]?.trim()) missing.push(name);
    }
  }
  if (env.PANCAKE_ORDER_CREATION_ENABLED?.trim().toLowerCase() !== "true") return missing;

  const required = [
    "AUTH_SECRET",
    "CMS_ADMIN_JWT_SECRET",
    "CRON_SECRET",
    "INTERNAL_API_KEY",
    "JWT_SECRET",
    "PANCAKE_POS_API_KEY",
    "PANCAKE_SHOP_ID",
    "PANCAKE_POS_API_URL",
    "RESEND_API_KEY",
    "RESEND_FROM_EMAIL",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_URL",
  ];
  if (enabled(env.PAYMENT_QRPH_ENABLED) || enabled(env.PAYMENT_CARD_ENABLED)) {
    required.push("HITPAY_API_KEY", "HITPAY_SALT");
  }
  if (env.CHANNEL_TENANT_KEY?.trim()) required.push("CHANNEL_WEBHOOK_SECRET");
  missing.push(...required.filter((name) => !env[name as keyof RuntimeReadinessEnv]?.trim()));
  if (env.PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED?.trim().toLowerCase() !== "true") {
    missing.push("PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED");
  } else if (!hasValidShippingProvinceAllowlist(env.PANCAKE_SHIPPING_ALLOWED_PROVINCES)) {
    missing.push("PANCAKE_SHIPPING_ALLOWED_PROVINCES");
  }
  const mutationSafetyReason = externalMutationBlockReason(env);
  if (mutationSafetyReason) missing.push("EXTERNAL_MUTATION_SAFETY");
  return [...new Set(missing)];
}
