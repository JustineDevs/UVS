#!/usr/bin/env node

/**
 * Read-only deployment smoke checks for services that are not covered by the
 * local contract suite. This never sends email and never writes to Redis.
 *
 * Run with an explicit target when checking a local env file:
 *   UVS_ENV_FILE=.env.production node scripts/check-external-integrations.mjs
 */

import dotenv from "dotenv";

const envFile = process.env.UVS_ENV_FILE?.trim();
if (envFile) dotenv.config({ path: envFile, override: true });

const timeoutMs = Number(process.env.UVS_EXTERNAL_CHECK_TIMEOUT_MS ?? 8_000);

function requiredFailures(names, env) {
  return names.filter((name) => !env[name]?.trim()).map((name) => `${name} is not configured`);
}

async function request(url, init, fetchImpl) {
  try {
    const response = await fetchImpl(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: response.status };
  } catch (error) {
    const errorCode = error && typeof error === "object" && "code" in error
      ? String(error.code)
      : error && typeof error === "object" && "cause" in error && error.cause && typeof error.cause === "object" && "code" in error.cause
        ? String(error.cause.code)
        : null;
    return { error: errorCode ?? (error instanceof Error ? error.name : "request_failed") };
  }
}

export async function runExternalIntegrationChecks({
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const failures = [];
  const resendKey = env.RESEND_API_KEY?.trim();
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim()?.replace(/\/$/, "");
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();

  failures.push(...requiredFailures(["RESEND_API_KEY", "RESEND_FROM_EMAIL"], env));
  failures.push(...requiredFailures(["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"], env));

  if (resendKey) {
    const result = await request(
      "https://api.resend.com/domains",
      { headers: { accept: "application/json", Authorization: `Bearer ${resendKey}` } },
      fetchImpl,
    );
    if (result.error) failures.push(`Resend connectivity failed (${result.error})`);
    else if (result.status !== 200) failures.push(`Resend credential check returned HTTP ${result.status}`);
  }

  if (upstashUrl && upstashToken) {
    const result = await request(
      `${upstashUrl}/ping`,
      { headers: { accept: "application/json", Authorization: `Bearer ${upstashToken}` } },
      fetchImpl,
    );
    if (result.error) failures.push(`Upstash connectivity failed (${result.error})`);
    else if (result.status !== 200) failures.push(`Upstash ping returned HTTP ${result.status}`);
  }

  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = await runExternalIntegrationChecks();
  if (failures.length) {
    console.error("External integration check failed:");
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("External integration check passed (read-only)." );
  }
}
