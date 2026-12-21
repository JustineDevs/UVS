/**
 * Centralized env-driven limits for optional Express or proxy gateways.
 * Checkout limits are enforced by the Worker route; keep this package independent of runtime-specific env reads.
 */

export function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}

export function readCheckoutIntentMaxPerWindow(): number {
  return readPositiveIntEnv("RATE_LIMIT_CHECKOUT_INTENT_MAX", 24);
}

export function readCheckoutBurstMaxPerWindow(): number {
  return readPositiveIntEnv("RATE_LIMIT_CHECKOUT_BURST_MAX", 8);
}

export function readCheckoutMaxPerLongWindow(): number {
  return readPositiveIntEnv("RATE_LIMIT_CHECKOUT_MAX", 30);
}

export function readPublicTrackMaxPerWindow(): number {
  return readPositiveIntEnv("RATE_LIMIT_PUBLIC_TRACK_MAX", 60);
}

export function expressWebhookRateLimitOptions(): {
  windowMs: number;
  max: number;
  standardHeaders: boolean;
  legacyHeaders: boolean;
} {
  return {
    windowMs: readPositiveIntEnv("RATE_LIMIT_WEBHOOK_WINDOW_MS", 60_000),
    max: readPositiveIntEnv("RATE_LIMIT_WEBHOOK_MAX", 300),
    standardHeaders: true,
    legacyHeaders: false,
  };
}

export function expressCheckoutIntentRateLimitOptions(): {
  windowMs: number;
  max: number;
  standardHeaders: boolean;
  legacyHeaders: boolean;
} {
  return {
    windowMs: readPositiveIntEnv("RATE_LIMIT_CHECKOUT_INTENT_WINDOW_MS", 60_000),
    max: readCheckoutIntentMaxPerWindow(),
    standardHeaders: true,
    legacyHeaders: false,
  };
}

export function expressCheckoutBurstRateLimitOptions(): {
  windowMs: number;
  max: number;
  standardHeaders: boolean;
  legacyHeaders: boolean;
} {
  return {
    windowMs: readPositiveIntEnv("RATE_LIMIT_CHECKOUT_BURST_WINDOW_MS", 60_000),
    max: readCheckoutBurstMaxPerWindow(),
    standardHeaders: true,
    legacyHeaders: false,
  };
}

export function expressCheckoutWindowRateLimitOptions(): {
  windowMs: number;
  max: number;
  standardHeaders: boolean;
  legacyHeaders: boolean;
} {
  return {
    windowMs: readPositiveIntEnv("RATE_LIMIT_CHECKOUT_WINDOW_MS", 15 * 60_000),
    max: readCheckoutMaxPerLongWindow(),
    standardHeaders: true,
    legacyHeaders: false,
  };
}

export function expressCatalogRateLimitOptions(): {
  windowMs: number;
  max: number;
  standardHeaders: boolean;
  legacyHeaders: boolean;
} {
  return {
    windowMs: readPositiveIntEnv("RATE_LIMIT_CATALOG_WINDOW_MS", 60_000),
    max: readPositiveIntEnv("RATE_LIMIT_CATALOG_MAX", 120),
    standardHeaders: true,
    legacyHeaders: false,
  };
}

export function expressPublicTrackRateLimitOptions(): {
  windowMs: number;
  max: number;
  standardHeaders: boolean;
  legacyHeaders: boolean;
} {
  return {
    windowMs: readPositiveIntEnv("RATE_LIMIT_PUBLIC_TRACK_WINDOW_MS", 60_000),
    max: readPublicTrackMaxPerWindow(),
    standardHeaders: true,
    legacyHeaders: false,
  };
}

/**
 * Commerce store: stricter cap for cart and checkout mutations (checkout velocity).
 * Applied at the Worker boundary so storefront and admin traffic share one policy.
 */
export function readStoreCheckoutPostMaxPerWindow(): number {
  return readPositiveIntEnv("RATE_LIMIT_STORE_CHECKOUT_POST_MAX", 60);
}

export function readStoreCheckoutPostWindowMs(): number {
  return readPositiveIntEnv("RATE_LIMIT_STORE_CHECKOUT_POST_WINDOW_MS", 60_000);
}

/** Express API `/compliance` routes (internal API key + sensitive data). */
export function expressComplianceApiRateLimitOptions(): {
  windowMs: number;
  max: number;
  standardHeaders: boolean;
  legacyHeaders: boolean;
} {
  return {
    windowMs: readPositiveIntEnv("RATE_LIMIT_COMPLIANCE_WINDOW_MS", 60_000),
    max: readPositiveIntEnv("RATE_LIMIT_COMPLIANCE_MAX", 60),
    standardHeaders: true,
    legacyHeaders: false,
  };
}
