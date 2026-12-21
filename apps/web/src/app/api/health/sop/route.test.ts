import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "./route";

test("SOP health fails closed when Worker readiness is unavailable", async () => {
  const previous = {
    apiUrl: process.env.API_URL,
  };
  const originalFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  globalThis.fetch = (async () => new Response(JSON.stringify({ status: "not_ready" }), { status: 503 })) as typeof fetch;

  try {
    const response = await GET();
    assert.equal(response.status, 503);
    const body = (await response.json()) as { status: string; worker: { readyReachable: boolean; origin: string | null }; deployment: { commitSha: string } };
    assert.equal(body.status, "degraded");
    assert.equal(body.worker.readyReachable, false);
    assert.equal(body.worker.origin, "https://worker.test");
    assert.equal(body.deployment.commitSha, "unknown");
  } finally {
    if (previous.apiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previous.apiUrl;
    globalThis.fetch = originalFetch;
  }
});

test("SOP health returns ready only when Worker readiness succeeds", async () => {
  const previous = {
    apiUrl: process.env.API_URL,
  };
  const originalFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.test";
  let target = "";
  globalThis.fetch = (async (input) => {
    target = String(input);
    return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
  }) as typeof fetch;

  try {
    const response = await GET();
    assert.equal(response.status, 200);
    const body = (await response.json()) as { status: string; worker: { readyReachable: boolean; origin: string | null }; deployment: { commitSha: string } };
    assert.equal(body.status, "ok");
    assert.equal(body.worker.readyReachable, true);
    assert.equal(body.worker.origin, "https://worker.test");
    assert.equal(body.deployment.commitSha, "unknown");
    assert.equal(target, "https://worker.test/readyz");
  } finally {
    if (previous.apiUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previous.apiUrl;
    globalThis.fetch = originalFetch;
  }
});
