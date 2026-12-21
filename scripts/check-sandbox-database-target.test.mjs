import assert from "node:assert/strict";
import test from "node:test";
import { validateSandboxDatabaseTarget } from "./check-sandbox-database-target.mjs";

test("sandbox database migration target requires the declared dedicated host", () => {
  assert.deepEqual(
    validateSandboxDatabaseTarget({ url: "postgresql://user:secret@sandbox-db.example.test:5432/app", expectedHost: "sandbox-db.example.test" }),
    { host: "sandbox-db.example.test", protocol: "postgresql:" },
  );
  assert.throws(
    () => validateSandboxDatabaseTarget({ url: "postgresql://user:secret@preview-db.example.test:5432/app", expectedHost: "sandbox-db.example.test" }),
    /host_mismatch/,
  );
});

test("sandbox database target rejects missing or non-Postgres URLs", () => {
  assert.throws(() => validateSandboxDatabaseTarget({ url: "", expectedHost: "sandbox-db.example.test" }), /missing/);
  assert.throws(() => validateSandboxDatabaseTarget({ url: "https://sandbox-db.example.test/app", expectedHost: "sandbox-db.example.test" }), /protocol_invalid/);
});
