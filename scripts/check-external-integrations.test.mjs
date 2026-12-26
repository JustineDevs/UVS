import test from "node:test";
import assert from "node:assert/strict";
import { runExternalIntegrationChecks } from "./check-external-integrations.mjs";

test("external integration check is read-only and accepts healthy responses", async () => {
  const requests = [];
  const failures = await runExternalIntegrationChecks({
    env: {
      RESEND_API_KEY: "resend-test",
      RESEND_FROM_EMAIL: "store@example.com",
      UPSTASH_REDIS_REST_URL: "https://redis.example.test",
      UPSTASH_REDIS_REST_TOKEN: "upstash-test",
    },
    fetchImpl: async (url, init) => {
      requests.push({ url: String(url), method: init?.method ?? "GET" });
      return new Response("{}", { status: 200 });
    },
  });

  assert.deepEqual(failures, []);
  assert.deepEqual(requests, [
    { url: "https://api.resend.com/domains", method: "GET" },
    { url: "https://redis.example.test/ping", method: "GET" },
  ]);
});

test("external integration check reports invalid provider configuration without exposing values", async () => {
  const failures = await runExternalIntegrationChecks({
    env: {
      RESEND_API_KEY: "resend-test",
      RESEND_FROM_EMAIL: "store@example.com",
      UPSTASH_REDIS_REST_URL: "https://redis.example.test",
      UPSTASH_REDIS_REST_TOKEN: "upstash-test",
    },
    fetchImpl: async (url) => new Response(String(url).includes("resend") ? "unauthorized" : "timeout", { status: String(url).includes("resend") ? 401 : 503 }),
  });

  assert.deepEqual(failures, [
    "Resend credential check returned HTTP 401",
    "Upstash ping returned HTTP 503",
  ]);
});

test("external integration check preserves a safe network error code", async () => {
  const failures = await runExternalIntegrationChecks({
    env: {
      RESEND_API_KEY: "resend-test",
      RESEND_FROM_EMAIL: "store@example.com",
      UPSTASH_REDIS_REST_URL: "https://redis.example.test",
      UPSTASH_REDIS_REST_TOKEN: "upstash-test",
    },
    fetchImpl: async (url) => {
      if (String(url).includes("resend")) return new Response("{}", { status: 200 });
      const error = new TypeError("network failure");
      Object.assign(error, { code: "ENOTFOUND" });
      throw error;
    },
  });

  assert.deepEqual(failures, ["Upstash connectivity failed (ENOTFOUND)"]);
});
