import { hasValidShippingProvinceAllowlist } from "./shipping-config.ts";

export type RuntimeReadinessEnv = {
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
  if (env.PANCAKE_ORDER_CREATION_ENABLED?.trim().toLowerCase() !== "true") return [];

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
  const missing = required.filter((name) => !env[name as keyof RuntimeReadinessEnv]?.trim());
  if (env.PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED?.trim().toLowerCase() !== "true") {
    missing.push("PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED");
  } else if (!hasValidShippingProvinceAllowlist(env.PANCAKE_SHIPPING_ALLOWED_PROVINCES)) {
    missing.push("PANCAKE_SHIPPING_ALLOWED_PROVINCES");
  }
  return [...new Set(missing)];
}
