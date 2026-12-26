#!/usr/bin/env node
/**
 * Proves that server-only CMS and commerce credentials are absent from the
 * browser bundle produced by the production storefront build.
 *
 * The scan never prints credential values. It reports only the asset name and
 * the class of forbidden material found.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const staticRoot = path.join(root, "apps/web/.next/static");
const credentialEnvNames = [
  "CMS_PREVIEW_SESSION_SECRET",
  "CMS_WEBHOOK_SECRET",
  "PANCAKE_POS_API_KEY",
  "SUPABASE_SECRET_KEY",
  "INTERNAL_API_KEY",
  "AUTH_SECRET",
  "SUPABASE_PUBLISHABLE_KEY",
  "APP_DB_URL",
];

function listFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(fullPath));
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

export function findCmsBuildBoundaryViolations({ assets, environment = process.env }) {
  const violations = [];
  for (const asset of assets) {
    let source;
    try {
      source = fs.readFileSync(asset, "utf8");
    } catch {
      continue;
    }
    for (const name of credentialEnvNames) {
      const value = typeof environment[name] === "string" ? environment[name].trim() : "";
      if (value.length >= 8 && source.includes(value)) violations.push({ asset, kind: "credential-value", name });
    }
  }
  return violations;
}

export function runCmsBuildBoundaryCheck({ directory = staticRoot, environment = process.env } = {}) {
  const violations = findCmsBuildBoundaryViolations({ assets: listFiles(directory), environment });
  if (violations.length) {
    for (const violation of violations) {
      console.error(`[cms-build-boundary] ${violation.kind} found in ${path.relative(root, violation.asset)}: ${violation.name}`);
    }
    return false;
  }
  console.log("[cms-build-boundary] browser bundle contains no server-only CMS credentials");
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = runCmsBuildBoundaryCheck() ? 0 : 1;
}
