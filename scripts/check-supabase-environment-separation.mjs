#!/usr/bin/env node

/**
 * Fail closed when Preview/local development and Production point at the same
 * Supabase project. Values are read from environment maps or dotenv-like files;
 * secrets are never printed.
 */
import fs from "node:fs";
import path from "node:path";

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs.readFileSync(file, "utf8")
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*["']?([^"']*)["']?\s*$/))
      .filter(Boolean)
      .map((match) => [match[1], match[2].trim()]),
  );
}

function projectRef(value) {
  try {
    const parsed = new URL(value);
    const username = decodeURIComponent(parsed.username).toLowerCase();
    const poolerRef = username.match(/^postgres\.([a-z0-9-]+)$/)?.[1];
    if (poolerRef) return poolerRef;
    const host = parsed.hostname.toLowerCase();
    return host.match(/^([a-z0-9-]+)\.supabase\.co$/)?.[1] ?? host;
  } catch {
    return "";
  }
}

export function validateSupabaseEnvironmentSeparation({ production, preview, requireProductionTenant = true }) {
  const errors = [];
  const productionOrganization = String(production?.DEFAULT_ORGANIZATION_ID ?? production?.CMS_ORGANIZATION_ID ?? "").trim();
  if (requireProductionTenant && (!productionOrganization || /^(local|test|dev|e2e)([-_]|@|$)/i.test(productionOrganization) || /^__.*__$/.test(productionOrganization))) {
    errors.push("Production organization must be a real production tenant; local, test, and placeholder values are forbidden.");
  }
  const resolveEnvironmentRef = (name, env) => {
    const apiRef = projectRef(env?.SUPABASE_URL ?? env?.NEXT_PUBLIC_SUPABASE_URL ?? "");
    const appRef = projectRef(env?.APP_DB_URL ?? "");
    if (apiRef && appRef && apiRef !== appRef) {
      errors.push(`${name} APP_DB_URL must belong to the same Supabase project as SUPABASE_URL.`);
    }
    return apiRef || appRef;
  };
  const productionRef = resolveEnvironmentRef("Production", production);
  const previewRef = resolveEnvironmentRef("Preview", preview);
  if (!productionRef) errors.push("Production Supabase URL is missing or invalid.");
  if (!previewRef) errors.push("Preview Supabase URL is missing or invalid.");
  if (productionRef && previewRef && productionRef === previewRef) {
    errors.push("Preview/local development must use a different Supabase project than Production.");
  }
  return errors;
}

export function runSupabaseEnvironmentSeparationCheck({ root = process.cwd() } = {}) {
  const production = readEnvFile(path.join(root, ".env.production"));
  const compareLocal = process.argv.includes("--local");
  const previewPath = compareLocal
    ? ".env.local"
    : fs.existsSync(path.join(root, ".env.preview"))
      ? ".env.preview"
      : ".env.local";
  if (!fs.existsSync(path.join(root, previewPath))) {
    console.error(`[supabase-environment] ${previewPath} is required; do not use the example file for a deployment.`);
    return false;
  }
  const preview = readEnvFile(path.join(root, previewPath));
  const errors = validateSupabaseEnvironmentSeparation({ production, preview, requireProductionTenant: !compareLocal });
  if (errors.length) {
    errors.forEach((error) => console.error(`[supabase-environment] ${error}`));
    return false;
  }
  console.log("[supabase-environment] Preview and Production use separate Supabase projects");
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = runSupabaseEnvironmentSeparationCheck() ? 0 : 1;
}
