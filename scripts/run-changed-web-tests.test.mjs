import test from "node:test";
import assert from "node:assert/strict";
import { resolveWebTestFiles } from "./run-changed-web-tests.mjs";

test("maps a web source file to its matching focused test", () => {
  assert.deepEqual(
    resolveWebTestFiles(["apps/web/src/lib/catalog-worker-fetch.ts"]),
    ["apps/web/src/lib/catalog-worker-fetch.test.ts"],
  );
});

test("maps a TSX implementation to a colocated TypeScript test", () => {
  assert.deepEqual(
    resolveWebTestFiles(["apps/web/src/components/OnboardingGuard.tsx"]),
    ["apps/web/src/components/OnboardingGuard.test.ts"],
  );
});

test("keeps an explicitly changed web test focused", () => {
  assert.deepEqual(
    resolveWebTestFiles(["apps/web/src/lib/catalog-worker-fetch.test.ts"]),
    ["apps/web/src/lib/catalog-worker-fetch.test.ts"],
  );
});

test("maps route handlers to their colocated route test", () => {
  assert.deepEqual(
    resolveWebTestFiles(["apps/web/src/app/api/health/sop/route.ts"]),
    ["apps/web/src/app/api/health/sop/route.test.ts"],
  );
});

test("falls back when a web source file has no matching test", () => {
  assert.equal(resolveWebTestFiles(["apps/web/src/lib/new-shared-adapter.ts"]), null);
});

test("falls back when a dependency package changes", () => {
  assert.equal(resolveWebTestFiles(["packages/ui/src/button.tsx"]), null);
});

test("falls back for integration tests that are excluded from the focused unit lane", () => {
  assert.equal(
    resolveWebTestFiles(["apps/web/src/app/api/admin/storefront-home/storefront-home.integration.test.ts"]),
    null,
  );
});
