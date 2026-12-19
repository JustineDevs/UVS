/**
 * Opaque, expiring cart-recovery capability.
 *
 * Server-only: reads CART_BIND_SECRET from env.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "crypto";

const CART_RECOVERY_PURPOSE = "cart-recovery";
const CART_RECOVERY_AUDIENCE = "cart-recovery";
const DEFAULT_KEY_VERSION = "v1";
const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const OPAQUE_CAPABILITY_VERSION = "v3";
const OPAQUE_PURPOSE = CART_RECOVERY_PURPOSE;
const OPAQUE_AUDIENCE = CART_RECOVERY_AUDIENCE;
type OpaqueCapabilityPurpose = typeof OPAQUE_PURPOSE;

export type CartRecoveryCapabilityScope = {
  customerEmail?: string;
  storeId?: string;
};

type ResolvedCartRecoveryCapability = {
  id: string;
  scope?: {
    customerEmailHash?: string;
    storeId?: string;
  };
};

function getSecret(): string | undefined {
  return process.env.CART_BIND_SECRET?.trim() || undefined;
}

function normalizeCapabilityScope(
  scope?: CartRecoveryCapabilityScope,
): ResolvedCartRecoveryCapability["scope"] {
  if (!scope) return undefined;
  const customerEmail = scope.customerEmail?.trim().toLowerCase();
  const storeId = scope.storeId?.trim();
  const customerEmailHash = customerEmail
    ? createHash("sha256").update(customerEmail).digest("hex")
    : undefined;
  return customerEmailHash || storeId
    ? { customerEmailHash, storeId }
    : undefined;
}

function opaqueKey(version: string): Buffer | null {
  if (version !== DEFAULT_KEY_VERSION) return null;
  const secret = getSecret();
  return secret ? createHash("sha256").update(secret).digest() : null;
}

export function generateCartRecoveryCapability(
  id: string,
  nowMs = Date.now(),
  ttlMs = DEFAULT_TTL_MS,
  purpose: OpaqueCapabilityPurpose = OPAQUE_PURPOSE,
  scope?: CartRecoveryCapabilityScope,
): string | null {
  const normalizedId = id.trim();
  if (
    !normalizedId ||
    !Number.isFinite(nowMs) ||
    !Number.isFinite(ttlMs) ||
    ttlMs <= 0
  ) {
    return null;
  }
  const issuedAt = Math.floor(nowMs / 1000);
  const expiresAt = Math.floor((nowMs + ttlMs) / 1000);
  const keyVersion = DEFAULT_KEY_VERSION;
  const key = opaqueKey(DEFAULT_KEY_VERSION);
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const payload = JSON.stringify({
    version: OPAQUE_CAPABILITY_VERSION,
    purpose,
    audience: OPAQUE_AUDIENCE,
    keyVersion,
    id: normalizedId,
    issuedAt,
    expiresAt,
    scope: normalizeCapabilityScope(scope),
  });
  const ciphertext = Buffer.concat([
    cipher.update(payload, "utf8"),
    cipher.final(),
  ]);
  return [
    OPAQUE_CAPABILITY_VERSION,
    keyVersion,
    String(issuedAt),
    String(expiresAt),
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function resolveCartRecoveryCapability(
  token: string,
  nowMs = Date.now(),
  expectedPurpose: OpaqueCapabilityPurpose = OPAQUE_PURPOSE,
): string | null {
  return (
    resolveCartRecoveryCapabilityDetails(token, nowMs, expectedPurpose)?.id ??
    null
  );
}

function resolveCartRecoveryCapabilityDetails(
  token: string,
  nowMs = Date.now(),
  expectedPurpose: OpaqueCapabilityPurpose = OPAQUE_PURPOSE,
): ResolvedCartRecoveryCapability | null {
  const [
    version,
    keyVersion,
    issuedAtRaw,
    expiresAtRaw,
    ivRaw,
    tagRaw,
    ciphertextRaw,
  ] = token.split(".");
  const issuedAt = Number(issuedAtRaw);
  const expiresAt = Number(expiresAtRaw);
  const nowSeconds = Math.floor(nowMs / 1000);
  if (
    version !== OPAQUE_CAPABILITY_VERSION ||
    !keyVersion ||
    !Number.isSafeInteger(issuedAt) ||
    !Number.isSafeInteger(expiresAt) ||
    issuedAt > nowSeconds ||
    expiresAt <= nowSeconds ||
    expiresAt <= issuedAt ||
    !ivRaw ||
    !tagRaw ||
    !ciphertextRaw
  )
    return null;
  const key = opaqueKey(keyVersion);
  if (!key) return null;
  try {
    const authTag = Buffer.from(tagRaw, "base64url");
    if (authTag.length !== 16) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivRaw, "base64url"),
      { authTagLength: 16 },
    );
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextRaw, "base64url")),
      decipher.final(),
    ]).toString("utf8");
    const payload = JSON.parse(plaintext) as {
      version?: string;
      purpose?: string;
      audience?: string;
      keyVersion?: string;
      id?: string;
      issuedAt?: number;
      expiresAt?: number;
      scope?: ResolvedCartRecoveryCapability["scope"];
    };
    if (
      payload.version !== version ||
      payload.purpose !== expectedPurpose ||
      payload.audience !== OPAQUE_AUDIENCE ||
      payload.keyVersion !== keyVersion ||
      payload.issuedAt !== issuedAt ||
      payload.expiresAt !== expiresAt ||
      typeof payload.id !== "string" ||
      !/^cart_[A-Za-z0-9_-]+$/.test(payload.id)
    )
      return null;
    const scope =
      payload.scope && typeof payload.scope === "object"
        ? {
            ...(typeof payload.scope.customerEmailHash === "string" &&
            /^[a-f0-9]{64}$/.test(payload.scope.customerEmailHash)
              ? { customerEmailHash: payload.scope.customerEmailHash }
              : {}),
            ...(typeof payload.scope.storeId === "string" &&
            payload.scope.storeId.trim()
              ? { storeId: payload.scope.storeId.trim().slice(0, 128) }
              : {}),
          }
        : undefined;
    return {
      id: payload.id,
      ...(scope && Object.keys(scope).length > 0 ? { scope } : {}),
    };
  } catch {
    return null;
  }
}
