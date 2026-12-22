import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { tryCmsRedirect } from "./cms-redirect";

test("coalesces concurrent CMS redirect reads and preserves the query string", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const previousFetch = globalThis.fetch;
  const pathname = `/redirect-cache-${crypto.randomUUID()}`;
  let requests = 0;
  process.env.SUPABASE_URL = "https://supabase.test";
  process.env.SUPABASE_PUBLISHABLE_KEY = "publishable-test-key";
  globalThis.fetch = async () => {
    requests += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return new Response(
      JSON.stringify([{ to_path: "/shop", status_code: 302, preserve_query: true }]),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const [first, second] = await Promise.all([
      tryCmsRedirect(new NextRequest(`https://store.test${pathname}?q=guitar`)),
      tryCmsRedirect(new NextRequest(`https://store.test${pathname}?q=guitar`)),
    ]);
    assert.equal(requests, 1);
    assert.equal(first?.status, 302);
    assert.equal(second?.headers.get("location"), "https://store.test/shop?q=guitar");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = previousKey;
  }
});

test("does not query CMS redirects for API paths", async () => {
  const previousFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return new Response("[]", { status: 200 });
  };
  try {
    const response = await tryCmsRedirect(new NextRequest("https://store.test/api/health"));
    assert.equal(response, null);
    assert.equal(requests, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
