import assert from "node:assert/strict";
import test from "node:test";

import { isAllowedBrowserOrigin, resolveAuthCallbackOrigin } from "./auth-callback-origin";

test("OAuth callback allows the explicit dev preview origin", () => {
  assert.equal(isAllowedBrowserOrigin("https://preview.uvmusicstore.shop", "https://preview.uvmusicstore.shop"), true);
  assert.equal(isAllowedBrowserOrigin("https://uvmusicstore.shop", "https://uvmusicstore.shop"), true);
  assert.equal(isAllowedBrowserOrigin("https://uvmusicstore.shop", "https://preview.uvmusicstore.shop"), false);
  assert.equal(isAllowedBrowserOrigin("https://preview.uvmusicstore.shop", "https://uvmusicstore.shop"), false);
  assert.equal(isAllowedBrowserOrigin("https://evil.example"), false);
  assert.equal(isAllowedBrowserOrigin("https://preview.uvmusicstore.shop.evil.example"), false);
});

test("preserves the trusted preview origin from the OAuth request", () => {
  assert.equal(
    resolveAuthCallbackOrigin(
      new Request("https://internal-vercel-origin.invalid/api/auth/callback"),
      "https://preview.uvmusicstore.shop",
    ),
    "https://preview.uvmusicstore.shop",
  );
});

test("uses the trusted forwarded preview host when the explicit origin is absent", () => {
  assert.equal(
    resolveAuthCallbackOrigin(
      new Request("https://internal-vercel-origin.invalid/api/auth/callback", {
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "preview.uvmusicstore.shop",
        },
      }),
      null,
    ),
      "https://preview.uvmusicstore.shop",
  );
});
