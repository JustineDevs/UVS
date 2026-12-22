import assert from "node:assert/strict";
import { describe, it, beforeEach, afterEach } from "node:test";
import {
  EMPTY_STOREFRONT_PUBLIC_METADATA,
  loadStorefrontPublicMetadataForPublic,
  mergeStorefrontPublicMetadataPayload,
  resolveStorefrontPublicMetadataWithEnv,
  storefrontSocialLinks,
} from "./storefront-public-metadata.js";

describe("mergeStorefrontPublicMetadataPayload", () => {
  it("returns empty strings for null input", () => {
    const m = mergeStorefrontPublicMetadataPayload(null);
    assert.deepEqual(m, EMPTY_STOREFRONT_PUBLIC_METADATA);
  });

  it("merges partial payload", () => {
    const m = mergeStorefrontPublicMetadataPayload({
      supportEmail: "a@b.co",
    });
    assert.equal(m.supportEmail, "a@b.co");
    assert.equal(m.instagramUrl, "");
  });

  it("normalizes configured social handles and omits empty links", () => {
    const links = storefrontSocialLinks({
      ...EMPTY_STOREFRONT_PUBLIC_METADATA,
      instagramUrl: "@universal.music.store",
      facebookUrl: "https://facebook.com/universal-music-store",
      tiktokUrl: "umsph",
      whatsappUrl: "https://wa.me/639171234567",
    });

    assert.deepEqual(links, [
      { label: "Instagram", href: "https://instagram.com/universal.music.store" },
      { label: "Facebook", href: "https://facebook.com/universal-music-store" },
      { label: "TikTok", href: "https://tiktok.com/@umsph" },
      { label: "WhatsApp", href: "https://wa.me/639171234567" },
    ]);
  });
});

it("uses the Worker public metadata contract when API_URL is configured", async () => {
  const previousUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  process.env.API_URL = "https://worker.example.test";
  let requestInit: RequestInit | undefined;
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://worker.example.test/storefront/public-metadata");
    requestInit = init;
    return new Response(JSON.stringify({ metadata: { storeName: "UVS" } }), { status: 200 });
  };
  try {
    assert.equal((await loadStorefrontPublicMetadataForPublic()).storeName, "UVS");
    assert.deepEqual((requestInit as { next?: unknown } | undefined)?.next, {
      revalidate: 30,
      tags: ["storefront:metadata"],
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousUrl;
  }
});

it("short-circuits repeated local Worker connection refusals during a build", async () => {
  const previousUrl = process.env.API_URL;
  const previousFetch = globalThis.fetch;
  const previousWarn = console.warn;
  let fetchCalls = 0;
  let warnings = 0;
  process.env.API_URL = "http://127.0.0.1:18787";
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw Object.assign(new TypeError("fetch failed"), {
      cause: { code: "ECONNREFUSED" },
    });
  };
  console.warn = () => {
    warnings += 1;
  };
  try {
    assert.deepEqual(await loadStorefrontPublicMetadataForPublic(), EMPTY_STOREFRONT_PUBLIC_METADATA);
    assert.deepEqual(await loadStorefrontPublicMetadataForPublic(), EMPTY_STOREFRONT_PUBLIC_METADATA);
    assert.equal(fetchCalls, 1);
    assert.equal(warnings, 0);
  } finally {
    globalThis.fetch = previousFetch;
    console.warn = previousWarn;
    if (previousUrl === undefined) delete process.env.API_URL;
    else process.env.API_URL = previousUrl;
  }
});

const ENV_KEYS = [
  "NEXT_PUBLIC_SUPPORT_EMAIL",
  "NEXT_PUBLIC_SUPPORT_PHONE",
] as const;

describe("resolveStorefrontPublicMetadataWithEnv", () => {
  let snapshot: Record<string, string | undefined>;

  beforeEach(() => {
    snapshot = {};
    for (const k of ENV_KEYS) {
      snapshot[k] = process.env[k];
      delete process.env[k];
    }
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (snapshot[k] === undefined) delete process.env[k];
      else process.env[k] = snapshot[k];
    }
  });

  it("prefers non-empty CMS over env", () => {
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL = "env@x.com";
    const r = resolveStorefrontPublicMetadataWithEnv({
      ...EMPTY_STOREFRONT_PUBLIC_METADATA,
      supportEmail: "cms@x.com",
    });
    assert.equal(r.supportEmail, "cms@x.com");
  });

  it("falls back to env when CMS empty", () => {
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL = "env@x.com";
    const r = resolveStorefrontPublicMetadataWithEnv(EMPTY_STOREFRONT_PUBLIC_METADATA);
    assert.equal(r.supportEmail, "env@x.com");
  });
});
