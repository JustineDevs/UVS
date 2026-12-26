import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeWorkerApiBaseUrl,
  workerApiBaseUrl,
  workerApiUrl,
} from "./worker-api-url";

test("normalizes a valid Worker base URL once", () => {
  assert.equal(
    normalizeWorkerApiBaseUrl("  https://worker.example.test/// "),
    "https://worker.example.test"
  );
  assert.equal(
    normalizeWorkerApiBaseUrl("https://worker.example.test/api/"),
    "https://worker.example.test/api"
  );
});

test("rejects missing and unsafe Worker base URLs", () => {
  assert.equal(normalizeWorkerApiBaseUrl(undefined), null);
  assert.equal(normalizeWorkerApiBaseUrl(""), null);
  assert.equal(normalizeWorkerApiBaseUrl("not-a-url"), null);
  assert.equal(normalizeWorkerApiBaseUrl("ftp://worker.example.test"), null);
});

test("builds a Worker route without double slashes", () => {
  const previous = process.env.API_URL;
  process.env.API_URL = "https://worker.example.test/";
  try {
    assert.equal(
      workerApiUrl("/store/carts"),
      "https://worker.example.test/store/carts"
    );
  } finally {
    if (previous === undefined) delete process.env.API_URL;
    else process.env.API_URL = previous;
  }
});

test("uses the canonical Worker for every Vercel Preview URL configuration", () => {
  assert.equal(
    workerApiUrl("/store/cart/reconcile", {
      API_URL: "https://unrelated-worker.example.test",
      VERCEL_ENV: "preview",
    }),
    "https://uvs-backend-preview.pcg0255.workers.dev/store/cart/reconcile"
  );
});

test("uses the canonical Worker when Vercel Preview is missing API_URL", () => {
  assert.equal(
    workerApiBaseUrl({ VERCEL_ENV: "preview" }),
    "https://uvs-backend-preview.pcg0255.workers.dev"
  );
});

test("does not override explicit production or local Worker configuration", () => {
  const retired = "https://uvs-backend-preview-sandbox.pcg0255.workers.dev";
  assert.equal(
    workerApiBaseUrl({ API_URL: retired, VERCEL_ENV: "production" }),
    retired
  );
  assert.equal(workerApiBaseUrl({ API_URL: retired }), retired);
});
