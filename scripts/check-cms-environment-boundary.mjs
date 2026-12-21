#!/usr/bin/env node
/**
 * Keeps CMS preview credentials out of browser-facing and production env files.
 * Values are never printed; only variable names are inspected.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const files = [".env.example", "docs/operations/preview.env.example", ".env.preview", ".env.production"];
const publicCmsCredentialPattern = /^NEXT_PUBLIC_.*(?:CMS|DRAFT|PREVIEW).*(?:TOKEN|SECRET|KEY|API[_-]?TOKEN)/i;
const publicSecretPattern = /^NEXT_PUBLIC_.*(?:SECRET|PRIVATE_KEY|API[_-]?TOKEN)$/i;
const productionDraftPattern = /(?:CMS|DRAFT|PREVIEW).*(?:TOKEN|API[_-]?KEY|SECRET|PRIVATE[_-]?KEY)/i;

function namesFor(file) {
  const fullPath = path.join(root, file);
  if (!fs.existsSync(fullPath)) return [];
  return fs
    .readFileSync(fullPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1])
    .filter(Boolean);
}

export function validateCmsEnvironmentNames(namesByFile) {
  const errors = [];
  for (const [file, names] of Object.entries(namesByFile)) {
    for (const name of names) {
      if (publicCmsCredentialPattern.test(name) || publicSecretPattern.test(name)) {
        errors.push(`[cms-env-boundary] browser-visible secret/preview variable in ${file}: ${name}`);
      }
    }
  }
  for (const name of namesByFile[".env.production"] ?? []) {
    if (
      productionDraftPattern.test(name) &&
      !["CMS_ADMIN_JWT_SECRET", "CMS_PREVIEW_SESSION_SECRET", "CMS_WEBHOOK_SECRET"].includes(name)
    ) {
      errors.push(`[cms-env-boundary] draft/preview credential in production env: ${name}`);
    }
  }
  const exampleNames = new Set(namesByFile[".env.example"] ?? []);
  for (const required of ["CMS_PREVIEW_SESSION_SECRET", "CMS_WEBHOOK_SECRET"]) {
    if (!exampleNames.has(required)) {
      errors.push(`[cms-env-boundary] missing server-only declaration in .env.example: ${required}`);
    }
  }
  const previewNames = new Set(
    (namesByFile[".env.preview"]?.length
      ? namesByFile[".env.preview"]
      : namesByFile["docs/operations/preview.env.example"]) ?? [],
  );
  for (const required of ["CMS_PREVIEW_SESSION_SECRET", "CMS_WEBHOOK_SECRET"]) {
    if (!previewNames.has(required)) {
      errors.push(`[cms-env-boundary] missing Preview declaration: ${required}`);
    }
  }
  return errors;
}

export function runCmsEnvironmentBoundaryCheck() {
  const errors = validateCmsEnvironmentNames(
    Object.fromEntries(files.map((file) => [file, namesFor(file)])),
  );
  if (errors.length > 0) {
    errors.forEach((error) => console.error(error));
    return false;
  }
  console.log("[cms-env-boundary] CMS preview credentials remain server-only");
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = runCmsEnvironmentBoundaryCheck() ? 0 : 1;
}
