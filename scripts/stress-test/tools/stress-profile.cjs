const PROFILES = new Set([
  "local-readonly",
  "local-simulated",
  "sandbox-mutation",
  "production-preflight",
]);

const PRODUCTION_HOSTS = new Set([
  "uvmusicstore.shop",
  "uvs-backend-production.pcg0255.workers.dev",
]);
const PRODUCTION_ORGANIZATION_ID = "uvs-production";
const PRODUCTION_PANCAKE_SHOP_ID = "430189493";

function normalizeOrigin(value, name) {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    throw new Error(`${name} must be an absolute http(s) origin`);
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`${name} must be a clean http(s) origin`);
  }
  return url.origin;
}

function isProductionOrigin(origin) {
  return PRODUCTION_HOSTS.has(new URL(origin).hostname);
}

function isLocalOrigin(origin) {
  return ["127.0.0.1", "localhost", "::1"].includes(new URL(origin).hostname);
}

function truthy(value) {
  return ["1", "true", "yes"].includes(String(value || "").trim().toLowerCase());
}

function validSandboxPermit(value, organizationId, shopId) {
  try {
    const permit = JSON.parse(String(value || ""));
    const expiresAt = Date.parse(String(permit.expiresAt || ""));
    return permit.version === 1 &&
      permit.organizationId === organizationId &&
      permit.shopId === shopId &&
      permit.paymentMode === "sandbox" &&
      ["held", "sandbox"].includes(permit.logisticsMode) &&
      permit.fulfillmentEnabled === false &&
      permit.orderPrefix === "UVS-TEST-" &&
      permit.maxOrders === 1 &&
      Number.isFinite(expiresAt) &&
      expiresAt > Date.now() &&
      expiresAt <= Date.now() + 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function resolveStressProfile(input = process.env) {
  const profile = String(input.UVS_STRESS_PROFILE || "local-readonly").trim();
  if (!PROFILES.has(profile)) {
    throw new Error(`UVS_STRESS_PROFILE must be one of: ${[...PROFILES].join(", ")}`);
  }

  const storefrontOrigin = normalizeOrigin(
    input.UVS_STRESS_STOREFRONT_ORIGIN || input.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${input.PLAYWRIGHT_WEB_PORT || "3000"}`,
    "storefront origin",
  );
  const workerOrigin = normalizeOrigin(
    input.UVS_STRESS_WORKER_ORIGIN || input.PLAYWRIGHT_WORKER_URL || `http://127.0.0.1:${input.CLOUDFLARE_DEV_PORT || "8787"}`,
    "worker origin",
  );
  const externalMutation = truthy(input.UVS_STRESS_ALLOW_EXTERNAL_MUTATION);
  const providerOrderCreation = truthy(input.PANCAKE_ORDER_CREATION_ENABLED);

  if (profile === "production-preflight" && externalMutation) {
    throw new Error("production-preflight cannot enable external mutation");
  }
  if (profile === "sandbox-mutation" && !externalMutation) {
    throw new Error("sandbox-mutation requires UVS_STRESS_ALLOW_EXTERNAL_MUTATION=1");
  }
  if (profile !== "sandbox-mutation" && providerOrderCreation) {
    throw new Error(`${profile} refuses PANCAKE_ORDER_CREATION_ENABLED=true`);
  }
  if (profile !== "production-preflight" && (
    String(input.DEFAULT_ORGANIZATION_ID || "").trim() === PRODUCTION_ORGANIZATION_ID ||
    String(input.PANCAKE_SHOP_ID || "").trim() === PRODUCTION_PANCAKE_SHOP_ID
  )) {
    throw new Error(`${profile} refuses production organization/shop target`);
  }
  if (profile !== "production-preflight" && (isProductionOrigin(storefrontOrigin) || isProductionOrigin(workerOrigin))) {
    throw new Error(`${profile} refuses production origin: ${storefrontOrigin} / ${workerOrigin}`);
  }
  if (profile === "local-readonly" || profile === "local-simulated") {
    if (!isLocalOrigin(storefrontOrigin) || !isLocalOrigin(workerOrigin)) {
      throw new Error(`${profile} requires localhost/127.0.0.1 origins`);
    }
  }
  if (profile === "sandbox-mutation" && !String(input.UVS_STRESS_SANDBOX_ORGANIZATION_ID || input.UVS_E2E_LOCAL_ORGANIZATION_ID || "").trim()) {
    throw new Error("sandbox-mutation requires UVS_STRESS_SANDBOX_ORGANIZATION_ID");
  }
  if (profile === "sandbox-mutation" && !String(input.UVS_STRESS_SANDBOX_SHOP_ID || "").trim()) {
    throw new Error("sandbox-mutation requires UVS_STRESS_SANDBOX_SHOP_ID");
  }
  if (profile === "sandbox-mutation" && String(input.DEFAULT_ORGANIZATION_ID || "").trim() !== String(input.UVS_STRESS_SANDBOX_ORGANIZATION_ID || input.UVS_E2E_LOCAL_ORGANIZATION_ID || "").trim()) {
    throw new Error("sandbox-mutation requires DEFAULT_ORGANIZATION_ID to match UVS_STRESS_SANDBOX_ORGANIZATION_ID");
  }
  if (profile === "sandbox-mutation" && String(input.PANCAKE_SHOP_ID || "").trim() !== String(input.UVS_STRESS_SANDBOX_SHOP_ID || "").trim()) {
    throw new Error("sandbox-mutation requires PANCAKE_SHOP_ID to match UVS_STRESS_SANDBOX_SHOP_ID");
  }
  if (profile === "sandbox-mutation" && !truthy(input.UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED)) {
    throw new Error("sandbox-mutation requires UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED=1");
  }
  if (profile === "sandbox-mutation" && !validSandboxPermit(input.UVS_STRESS_SANDBOX_PERMIT, String(input.DEFAULT_ORGANIZATION_ID || "").trim(), String(input.PANCAKE_SHOP_ID || "").trim())) {
    throw new Error("sandbox-mutation requires a valid, unexpired, exact-scope UVS_STRESS_SANDBOX_PERMIT");
  }

  return Object.freeze({
    profile,
    storefrontOrigin,
    workerOrigin,
    allowExternalMutation: profile === "sandbox-mutation" && externalMutation,
    orderCreationEnabled: profile === "sandbox-mutation" && providerOrderCreation,
  });
}

function assertStressProfile(input = process.env) {
  const context = resolveStressProfile(input);
  console.log(`[stress-profile] ${context.profile} storefront=${context.storefrontOrigin} worker=${context.workerOrigin} externalMutation=${context.allowExternalMutation}`);
  return context;
}

module.exports = { assertStressProfile, resolveStressProfile, isProductionOrigin };
