import assert from "node:assert/strict";
import { test } from "node:test";

import {
  parseUpstashRestNumber,
  rateLimitFixedWindow,
} from "./storefront-api-rate-limit";

const env = process.env as Record<string, string | undefined>;

test("parseUpstashRestNumber accepts JSON result", () => {
  assert.equal(parseUpstashRestNumber('{"result":7}'), 7);
  assert.equal(parseUpstashRestNumber('{"result":-1}'), -1);
});

test("parseUpstashRestNumber accepts legacy plain number", () => {
  assert.equal(parseUpstashRestNumber("42"), 42);
});

test("fixed window allows up to max requests then rejects", async () => {
  const key = `burst-${Date.now()}-${Math.random()}`;
  const max = 25;
  const windowMs = 60_000;
  for (let i = 0; i < max; i++) {
    const r = await rateLimitFixedWindow(key, max, windowMs);
    assert.equal(r.ok, true);
  }
  const blocked = await rateLimitFixedWindow(key, max, windowMs);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.ok(blocked.retryAfterSec >= 1);
  }
});

test("production fails closed when the shared limiter is not configured", async () => {
  const originalNodeEnv = env.NODE_ENV;
  const originalUrl = env.UPSTASH_REDIS_REST_URL;
  const originalToken = env.UPSTASH_REDIS_REST_TOKEN;
  const originalLocal = env.UVS_E2E_LOCAL;
  env.NODE_ENV = "production";
  delete env.UPSTASH_REDIS_REST_URL;
  delete env.UPSTASH_REDIS_REST_TOKEN;
  delete env.UVS_E2E_LOCAL;
  try {
    const result = await rateLimitFixedWindow(
      `missing-${Date.now()}`,
      10,
      60_000
    );
    assert.equal(result.ok, false);
  } finally {
    if (originalNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = originalNodeEnv;
    if (originalUrl === undefined) delete env.UPSTASH_REDIS_REST_URL;
    else env.UPSTASH_REDIS_REST_URL = originalUrl;
    if (originalToken === undefined) delete env.UPSTASH_REDIS_REST_TOKEN;
    else env.UPSTASH_REDIS_REST_TOKEN = originalToken;
    if (originalLocal === undefined) delete env.UVS_E2E_LOCAL;
    else env.UVS_E2E_LOCAL = originalLocal;
  }
});

test("Vercel Preview uses the bounded sandbox limiter without Upstash", async () => {
  const originalNodeEnv = env.NODE_ENV;
  const originalVercelEnv = env.VERCEL_ENV;
  const originalUrl = env.UPSTASH_REDIS_REST_URL;
  const originalToken = env.UPSTASH_REDIS_REST_TOKEN;
  env.NODE_ENV = "production";
  env.VERCEL_ENV = "preview";
  delete env.UPSTASH_REDIS_REST_URL;
  delete env.UPSTASH_REDIS_REST_TOKEN;
  try {
    const result = await rateLimitFixedWindow(
      `preview-${Date.now()}`,
      10,
      60_000
    );
    assert.equal(result.ok, true);
  } finally {
    if (originalNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = originalNodeEnv;
    if (originalVercelEnv === undefined) delete env.VERCEL_ENV;
    else env.VERCEL_ENV = originalVercelEnv;
    if (originalUrl === undefined) delete env.UPSTASH_REDIS_REST_URL;
    else env.UPSTASH_REDIS_REST_URL = originalUrl;
    if (originalToken === undefined) delete env.UPSTASH_REDIS_REST_TOKEN;
    else env.UPSTASH_REDIS_REST_TOKEN = originalToken;
  }
});

test("production fails closed when the shared limiter request fails", async () => {
  const originalNodeEnv = env.NODE_ENV;
  const originalUrl = env.UPSTASH_REDIS_REST_URL;
  const originalToken = env.UPSTASH_REDIS_REST_TOKEN;
  const originalLocal = env.UVS_E2E_LOCAL;
  const originalFetch = globalThis.fetch;
  env.NODE_ENV = "production";
  env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
  env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  delete env.UVS_E2E_LOCAL;
  globalThis.fetch = async () => {
    throw new Error("redis unavailable");
  };
  try {
    const result = await rateLimitFixedWindow(
      `failure-${Date.now()}`,
      10,
      60_000
    );
    assert.equal(result.ok, false);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = originalNodeEnv;
    if (originalUrl === undefined) delete env.UPSTASH_REDIS_REST_URL;
    else env.UPSTASH_REDIS_REST_URL = originalUrl;
    if (originalToken === undefined) delete env.UPSTASH_REDIS_REST_TOKEN;
    else env.UPSTASH_REDIS_REST_TOKEN = originalToken;
    if (originalLocal === undefined) delete env.UVS_E2E_LOCAL;
    else env.UVS_E2E_LOCAL = originalLocal;
  }
});
