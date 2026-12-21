#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

export const SENSITIVE_ENV_FILES = [
  ".env",
  ".env.local",
  ".env.production",
  ".vercel/.env.preview.local",
];

export function insecureSecretFiles({ root = process.cwd(), platform = process.platform } = {}) {
  if (platform === "win32") return [];
  return SENSITIVE_ENV_FILES.flatMap((relativePath) => {
    const filePath = path.join(root, relativePath);
    if (!fs.existsSync(filePath)) return [];
    const mode = fs.statSync(filePath).mode & 0o777;
    return mode & 0o077 ? [{ path: relativePath, mode: mode.toString(8).padStart(3, "0") }] : [];
  });
}

export function runSecretFilePermissionCheck(options = {}) {
  const insecure = insecureSecretFiles(options);
  if (insecure.length > 0) {
    for (const file of insecure) {
      console.error(`[secret-files] ${file.path} must not be group/world accessible (mode ${file.mode}); use chmod 600`);
    }
    return false;
  }
  console.log("[secret-files] sensitive environment files are owner-only or absent");
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = runSecretFilePermissionCheck() ? 0 : 1;
}
