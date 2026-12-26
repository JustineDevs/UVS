"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { assertStorefrontDeploymentBoundary } = require("./storefront-deployment-boundary.cjs");

const base = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  API_URL: "https://uvs-backend-preview.pcg0255.workers.dev",
  NEXT_PUBLIC_SITE_URL: "https://preview.uvmusicstore.shop",
  PUBLIC_STOREFRONT_URL: "https://preview.uvmusicstore.shop",
  NEXT_PUBLIC_STOREFRONT_URL: "https://preview.uvmusicstore.shop",
};

test("preview Storefront is pinned to the preview Worker and domain", () => {
  assert.deepEqual(assertStorefrontDeploymentBoundary(base), { checked: true, target: "preview" });
  assert.throws(() => assertStorefrontDeploymentBoundary({ ...base, API_URL: "https://uvs-backend-production.pcg0255.workers.dev" }), /must use/);
  assert.throws(() => assertStorefrontDeploymentBoundary({ ...base, NEXT_PUBLIC_SITE_URL: "https://uvmusicstore.shop" }), /must use/);
});

test("production Storefront is pinned to the production Worker/domain and main branch", () => {
  assert.deepEqual(assertStorefrontDeploymentBoundary({ ...base, VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main", API_URL: "https://uvs-backend-production.pcg0255.workers.dev", NEXT_PUBLIC_SITE_URL: "https://uvmusicstore.shop", PUBLIC_STOREFRONT_URL: "https://uvmusicstore.shop", NEXT_PUBLIC_STOREFRONT_URL: "https://uvmusicstore.shop" }), { checked: true, target: "production" });
  assert.throws(() => assertStorefrontDeploymentBoundary({ ...base, VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "dev", API_URL: "https://uvs-backend-production.pcg0255.workers.dev", NEXT_PUBLIC_SITE_URL: "https://uvmusicstore.shop", PUBLIC_STOREFRONT_URL: "https://uvmusicstore.shop", NEXT_PUBLIC_STOREFRONT_URL: "https://uvmusicstore.shop" }), /main branch/);
  assert.throws(() => assertStorefrontDeploymentBoundary({ ...base, VERCEL_ENV: "production" }), /main branch/);
});

test("local and non-Vercel builds do not inherit the Vercel deployment gate", () => {
  assert.deepEqual(assertStorefrontDeploymentBoundary({ VERCEL: "0", API_URL: "http://127.0.0.1:8787" }), { checked: false, target: null });
});

test("local development cannot target the production Worker", () => {
  assert.throws(
    () => assertStorefrontDeploymentBoundary({ VERCEL: "0", API_URL: "https://uvs-backend-production.pcg0255.workers.dev" }),
    /must not target the production Worker/,
  );
});

test("all Storefront Worker URL aliases must agree", () => {
  assert.throws(
    () => assertStorefrontDeploymentBoundary({ VERCEL: "1", VERCEL_ENV: "preview", API_URL: "https://uvs-backend-preview.pcg0255.workers.dev", NEXT_PUBLIC_API_URL: "https://uvs-backend-production.pcg0255.workers.dev" }),
    /must target the same Worker/,
  );
});
