import assert from "node:assert/strict";
import test from "node:test";
import { requireLocalDatabaseUrl } from "./dev-environment-contract.mjs";

test("accepts only a Postgres local database URL", () => {
  assert.equal(
    requireLocalDatabaseUrl({ APP_DB_URL: "postgresql://localhost:5432/uvs" }),
    "postgresql://localhost:5432/uvs",
  );
  assert.equal(
    requireLocalDatabaseUrl({ APP_DB_URL: "postgres://localhost/uvs" }),
    "postgres://localhost/uvs",
  );
});

test("rejects missing, malformed, and non-Postgres local database values", () => {
  assert.throws(() => requireLocalDatabaseUrl({}), /APP_DB_URL is required/);
  assert.throws(
    () => requireLocalDatabaseUrl({ APP_DB_URL: "not-a-url" }),
    /valid Postgres connection URL/,
  );
  assert.throws(
    () => requireLocalDatabaseUrl({ APP_DB_URL: "https://example.test/db" }),
    /postgres:\/\/ or postgresql:\/\//,
  );
});
