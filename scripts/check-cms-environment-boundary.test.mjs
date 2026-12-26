import assert from "node:assert/strict";
import test from "node:test";
import { validateCmsEnvironmentNames } from "./check-cms-environment-boundary.mjs";

const requiredExample = ["CMS_PREVIEW_SESSION_SECRET", "CMS_WEBHOOK_SECRET"];

test("rejects browser-visible CMS credentials, including generic CMS token names", () => {
  const errors = validateCmsEnvironmentNames({
    ".env.example": [...requiredExample, "NEXT_PUBLIC_CMS_TOKEN"],
    ".env.production": [],
    "docs/operations/preview.env.example": requiredExample,
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /NEXT_PUBLIC_CMS_TOKEN/);
});

test("rejects preview credentials in production but permits the signed session secret", () => {
  const errors = validateCmsEnvironmentNames({
    ".env.example": requiredExample,
    ".env.production": ["CMS_PREVIEW_API_KEY", "CMS_PREVIEW_SESSION_SECRET"],
    "docs/operations/preview.env.example": requiredExample,
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /CMS_PREVIEW_API_KEY/);
});

test("accepts the server-only environment contract", () => {
  assert.deepEqual(
    validateCmsEnvironmentNames({
      ".env.example": requiredExample,
      ".env.production": ["CMS_ADMIN_JWT_SECRET", "CMS_PREVIEW_SESSION_SECRET", "CMS_WEBHOOK_SECRET"],
      "docs/operations/preview.env.example": requiredExample,
    }),
    [],
  );
});
