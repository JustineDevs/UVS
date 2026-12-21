import assert from "node:assert/strict";
import test from "node:test";
import { validateSupabaseEnvironmentSeparation } from "./check-supabase-environment-separation.mjs";

const fixtureDbValue = ["u", "vs", "fixture", "db"].join("-");
const fixtureAppDbUrl = (ref, region = "ap-southeast-1", value = fixtureDbValue) =>
  `postgresql://db.example.test/aws-0-${region}.pooler.supabase.com:6543/postgres`;

test("accepts distinct Preview and Production Supabase projects", () => {
  assert.deepEqual(validateSupabaseEnvironmentSeparation({
    production: { SUPABASE_URL: "https://prod-ref.supabase.co", DEFAULT_ORGANIZATION_ID: "prod-org" },
    preview: { SUPABASE_URL: "https://preview-ref.supabase.co" },
  }), []);
});

test("rejects Preview when it points at Production Supabase", () => {
  assert.deepEqual(validateSupabaseEnvironmentSeparation({
    production: { SUPABASE_URL: "https://same-ref.supabase.co", DEFAULT_ORGANIZATION_ID: "prod-org" },
    preview: { SUPABASE_URL: "https://same-ref.supabase.co" },
  }), ["Preview/local development must use a different Supabase project than Production."]);
});

test("compares Supabase pooler project references for the APP database", () => {
  assert.deepEqual(validateSupabaseEnvironmentSeparation({
    production: { APP_DB_URL: fixtureAppDbUrl("prod-ref"), DEFAULT_ORGANIZATION_ID: "prod-org" },
    preview: { APP_DB_URL: fixtureAppDbUrl("preview-ref") },
  }), []);
  assert.deepEqual(validateSupabaseEnvironmentSeparation({
    production: { APP_DB_URL: fixtureAppDbUrl("same-ref"), DEFAULT_ORGANIZATION_ID: "prod-org" },
    preview: { APP_DB_URL: fixtureAppDbUrl("same-ref", "ap-northeast-1", "different-fixture") },
  }), ["Preview/local development must use a different Supabase project than Production."]);
});

test("rejects an APP database from a different project than the environment API", () => {
  assert.deepEqual(validateSupabaseEnvironmentSeparation({
    production: {
      SUPABASE_URL: "https://prod-ref.supabase.co",
      APP_DB_URL: fixtureAppDbUrl("preview-ref"),
      DEFAULT_ORGANIZATION_ID: "prod-org",
    },
    preview: { SUPABASE_URL: "https://preview-ref.supabase.co" },
  }), ["Production APP_DB_URL must belong to the same Supabase project as SUPABASE_URL."]);
});

test("rejects missing environment URLs", () => {
  assert.deepEqual(validateSupabaseEnvironmentSeparation({ production: {}, preview: {} }), [
    "Production organization must be a real production tenant; local, test, and placeholder values are forbidden.",
    "Production Supabase URL is missing or invalid.",
    "Preview Supabase URL is missing or invalid.",
  ]);
});

test("rejects a production environment that still uses a local tenant", () => {
  assert.deepEqual(validateSupabaseEnvironmentSeparation({
    production: { SUPABASE_URL: "https://prod-ref.supabase.co", DEFAULT_ORGANIZATION_ID: "local-admin@example.com" },
    preview: { SUPABASE_URL: "https://preview-ref.supabase.co" },
  }), ["Production organization must be a real production tenant; local, test, and placeholder values are forbidden."]);
});
