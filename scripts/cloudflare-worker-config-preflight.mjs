import { readFileSync } from "node:fs";

function environmentBlock(config, name, nextName) {
  const start = config.indexOf(`"${name}": {`);
  if (start < 0) return "";
  const end = nextName ? config.indexOf(`"${nextName}": {`, start + 1) : config.length;
  return config.slice(start, end < 0 ? config.length : end);
}

function hasHyperdriveBinding(block, binding) {
  return block
    .split("\n")
    .some((line) => !line.trim().startsWith("//") && new RegExp(`\"binding\"\\s*:\\s*\"${binding}\"`).test(line));
}

export function validateWorkerConfig(config, options = {}) {
  const forbiddenBindings = [
    /["']containers["']\s*:/,
    /[A-Z0-9_]*_CONTAINER\b/,
    /Dockerfile\.[a-z0-9_-]+/i,
  ];
  const forbidden = forbiddenBindings.find((pattern) => pattern.test(config));
  if (forbidden) {
    return {
      ok: false,
      message: `Worker-only deployment cannot contain a container binding/runtime reference: ${forbidden}`,
    };
  }
  const envStart = config.indexOf('"env"');
  const rootConfig = envStart >= 0 ? config.slice(0, envStart) : config;
  if (/"vars"\s*:/.test(rootConfig)) {
    return {
      ok: false,
      message: "Worker vars must be declared inside dev and production; root-level shared vars are not allowed.",
    };
  }
  const environments = [
    ["dev", environmentBlock(config, "dev", "production")],
    ["production", environmentBlock(config, "production")],
  ];
  const missing = environments
    .filter(([, block]) => !hasHyperdriveBinding(block, "APP_HYPERDRIVE"))
    .map(([name]) => name);

  if (missing.length > 0) {
    return {
      ok: false,
      message: `Missing APP_HYPERDRIVE binding in: ${missing.join(", ")}. Provision the UVS application database Hyperdrive before deployment.`,
    };
  }

  const requiredVars = [
    "ALLOWED_ORIGINS",
    "PUBLIC_SITE_URL",
    "PUBLIC_WORKER_URL",
    "CMS_ORGANIZATION_ID",
    "DEFAULT_ORGANIZATION_ID",
    "APP_ENV",
    "PANCAKE_SHOP_ID",
    "PANCAKE_POS_API_URL",
    "PANCAKE_ORDER_CREATION_ENABLED",
    "PANCAKE_SHIPPING_ALLOWED_PROVINCES",
    "PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED",
    "HITPAY_API_BASE_URL",
    "PAYMENT_COD_ENABLED",
    "PAYMENT_QRPH_ENABLED",
    "PAYMENT_CARD_ENABLED",
  ];
  const missingVars = environments.flatMap(([name, block]) =>
    requiredVars
      .filter((key) => !new RegExp(`"${key}"\\s*:`).test(block))
      .map((key) => `${name}.${key}`),
  );
  if (missingVars.length > 0) {
    return {
      ok: false,
      message: `Environment-specific Worker vars must be explicit in dev and production; missing: ${missingVars.join(", ")}.`,
    };
  }

  const dev = environments[0][1];
  const production = environments[1][1];
  const devSite = /"PUBLIC_SITE_URL"\s*:\s*"https:\/\/preview\.uvmusicstore\.shop"/.test(dev);
  const productionSite = /"PUBLIC_SITE_URL"\s*:\s*"https:\/\/uvmusicstore\.shop"/.test(production);
  const devOrigins = /"ALLOWED_ORIGINS"\s*:\s*"[^"]*preview\.uvmusicstore\.shop/.test(dev);
  const devAllowsProduction = /"ALLOWED_ORIGINS"\s*:\s*"[^"]*https:\/\/uvmusicstore\.shop(?:,|")/.test(dev);
  const productionOrigins = /"ALLOWED_ORIGINS"\s*:\s*"[^"]*uvmusicstore\.shop/.test(production);
  const productionAllowsPreview = /"ALLOWED_ORIGINS"\s*:\s*"[^"]*preview\.uvmusicstore\.shop/.test(production);
  const devWorker = /"PUBLIC_WORKER_URL"\s*:\s*"https:\/\/uvs-backend-preview\.[^"]+\.workers\.dev"/.test(dev);
  const productionWorker = /"PUBLIC_WORKER_URL"\s*:\s*"https:\/\/uvs-backend-production\.[^"]+\.workers\.dev"/.test(production);
  if (!devSite || !productionSite || !devOrigins || devAllowsProduction || !productionOrigins || productionAllowsPreview || !devWorker || !productionWorker) {
    return {
      ok: false,
      message: "Worker environment origins are misaligned: dev must use the preview site and preview Worker; production must use the stable site and production Worker.",
    };
  }

  const devUsesSandboxHitPay = /"HITPAY_API_BASE_URL"\s*:\s*"https:\/\/api\.sandbox\.hit-pay\.com"/.test(dev);
  const productionUsesLiveHitPay = /"HITPAY_API_BASE_URL"\s*:\s*"https:\/\/api\.hit-pay\.com"/.test(production)
    && !/sandbox\.hit-pay\.com/.test(production);
  const devOrderCreationDisabled = /"PANCAKE_ORDER_CREATION_ENABLED"\s*:\s*"false"/.test(dev);
  const productionOrderCreationEnabled = /"PANCAKE_ORDER_CREATION_ENABLED"\s*:\s*"true"/.test(production);
  const productionCodOnly = /"PAYMENT_COD_ENABLED"\s*:\s*"true"/.test(production)
    && /"PAYMENT_QRPH_ENABLED"\s*:\s*"false"/.test(production)
    && /"PAYMENT_CARD_ENABLED"\s*:\s*"false"/.test(production);
  const previewShop = /"PANCAKE_SHOP_ID"\s*:\s*"1943092442"/.test(dev);
  const productionShop = /"PANCAKE_SHOP_ID"\s*:\s*"430189493"/.test(production);
  const devUsesPancake = /"PANCAKE_POS_API_URL"\s*:\s*"https:\/\/pos\.pages\.fm(?:\/api\/v1)?"/.test(dev);
  const productionUsesPancake = /"PANCAKE_POS_API_URL"\s*:\s*"https:\/\/pos\.pages\.fm(?:\/api\/v1)?"/.test(production);
  const environmentNames = /"APP_ENV"\s*:\s*"dev"/.test(dev) && /"APP_ENV"\s*:\s*"production"/.test(production);
  if (!devUsesSandboxHitPay || !productionUsesLiveHitPay || !devUsesPancake || !productionUsesPancake || !devOrderCreationDisabled || !productionOrderCreationEnabled || !productionCodOnly || !previewShop || !productionShop || !environmentNames) {
    return {
      ok: false,
      message: "Worker payment/POS environments are misaligned: dev must use Pancake at pos.pages.fm, HitPay sandbox, and shop 1943092442; production must use the same Pancake origin, live HitPay, shop 430189493, and explicit COD-only flags.",
    };
  }

  if (options.target !== "dev") {
    const productionOrganization = options.productionOrganization?.trim() || (production.match(/"DEFAULT_ORGANIZATION_ID"\s*:\s*"([^"]*)"/)?.[1]?.trim() ?? "");
    const productionCmsOrganization = options.productionOrganization?.trim() || (production.match(/"CMS_ORGANIZATION_ID"\s*:\s*"([^"]*)"/)?.[1]?.trim() ?? "");
    if ([productionOrganization, productionCmsOrganization].some((value) => !value || /^(e2e|test|local|dev)([-_]|$)/i.test(value) || /^__.*__$/.test(value))) {
      return {
        ok: false,
        message: "Production Worker organization vars must be a real production tenant; test, local, development, and placeholder values are forbidden.",
      };
    }
  }

  return { ok: true, message: "Worker database bindings, tenant routing, Pancake shops, and environment-specific vars are explicit for dev and production." };
}

export function runWorkerConfigPreflight(path = "wrangler.jsonc", options = {}) {
  const outcome = validateWorkerConfig(readFileSync(path, "utf8"), options);
  if (!outcome.ok) {
    console.error(`[cloudflare-worker-config-preflight] ${outcome.message}`);
    return false;
  }
  console.log(`[cloudflare-worker-config-preflight] ${outcome.message}`);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const organizationFlag = process.argv.indexOf("--production-org");
  const productionOrganization = organizationFlag >= 0 ? process.argv[organizationFlag + 1] : undefined;
  process.exitCode = runWorkerConfigPreflight("wrangler.jsonc", { target: process.argv.includes("--dev") ? "dev" : "production", productionOrganization }) ? 0 : 1;
}
