#!/usr/bin/env node

export function validateSandboxDatabaseTarget({ url, expectedHost }) {
  const rawUrl = String(url ?? "").trim();
  const host = String(expectedHost ?? "").trim().toLowerCase();
  if (!rawUrl || !host) throw new Error("sandbox_database_target_missing");
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("sandbox_database_url_invalid");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") throw new Error("sandbox_database_url_protocol_invalid");
  if (parsed.hostname.toLowerCase() !== host) throw new Error("sandbox_database_host_mismatch");
  return { host: parsed.hostname.toLowerCase(), protocol: parsed.protocol };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const result = validateSandboxDatabaseTarget({ url: process.env.APP_DB_URL, expectedHost: process.env.UVS_SANDBOX_DB_HOST });
    console.log(JSON.stringify({ ok: true, host: result.host }));
  } catch (error) {
    console.error(`[sandbox-database-target] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
