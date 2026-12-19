#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const SUPABASE_BLOCKS = {
  PREVIEW: [
    "APP_DB_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_STORAGE_URL",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ],
  PRODUCTION: [
    "APP_DB_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_STORAGE_URL",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ],
};

export function parseEnvNames(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1])
    .filter(Boolean);
}

export function parseEnvValues(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map(([, name, value]) => [name, value.replace(/^(['"])(.*)\1$/, "$2")]),
  );
}

export function validateProductionEnv(text) {
  const values = parseEnvValues(text);
  const errors = [];
  if (["1", "true", "yes"].includes(String(values.UVS_E2E_LOCAL ?? "").toLowerCase())) {
    errors.push(".env.production must not enable UVS_E2E_LOCAL");
  }
  if (values.UVS_STRESS_PROFILE === "local-simulated") {
    errors.push(".env.production must not use the local-simulated stress profile");
  }
  if (
    ["1", "true", "yes"].includes(String(values.PANCAKE_ORDER_CREATION_ENABLED ?? "").toLowerCase()) &&
    ["1", "true", "yes"].includes(String(values.UVS_E2E_LOCAL ?? "").toLowerCase())
  ) {
    errors.push("production Pancake order creation cannot be combined with UVS_E2E_LOCAL");
  }
  return errors;
}

export function validateEnvExample(text) {
  const names = parseEnvNames(text);
  const errors = [];
  const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
  if (duplicates.length) errors.push(`duplicate keys: ${[...new Set(duplicates)].join(", ")}`);

  for (const [prefix, required] of Object.entries(SUPABASE_BLOCKS)) {
    for (const name of required) {
      if (!names.includes(`${prefix}_${name}`)) errors.push(`missing ${prefix}_${name}`);
    }
  }

  const runtimeKeys = new Set(Object.values(SUPABASE_BLOCKS).flat());
  for (const name of names) {
    if (runtimeKeys.has(name)) errors.push(`unscoped Supabase runtime key in .env.example: ${name}`);
  }
  return errors;
}

export function runEnvExampleContract({ root = process.cwd() } = {}) {
  const file = path.join(root, ".env.example");
  if (!fs.existsSync(file)) {
    console.error("[env-example] .env.example is missing");
    return false;
  }
  const errors = validateEnvExample(fs.readFileSync(file, "utf8"));
  if (errors.length) {
    errors.forEach((error) => console.error(`[env-example] ${error}`));
    return false;
  }
  const productionFile = path.join(root, ".env.production");
  if (fs.existsSync(productionFile)) {
    const productionErrors = validateProductionEnv(fs.readFileSync(productionFile, "utf8"));
    if (productionErrors.length) {
      productionErrors.forEach((error) => console.error(`[env-example] ${error}`));
      return false;
    }
  }
  console.log("[env-example] Preview and Production Supabase blocks are explicit and unique");
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = runEnvExampleContract() ? 0 : 1;
}
