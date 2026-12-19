import assert from "node:assert/strict";
import test from "node:test";
import { isLocalAuthBypassEnabled } from "./auth-policy";

test("local auth bypass accepts every supported development flag", () => {
  for (const name of ["AUTH_DISABLED", "AUTH_DISABLE", "NEXT_PUBLIC_AUTH_DISABLED", "NEXT_PUBLIC_AUTH_DISABLE"]) {
    assert.equal(
      isLocalAuthBypassEnabled({ NODE_ENV: "development", [name]: "true" }),
      true,
      name,
    );
  }
});

test("production ignores local auth bypass flags", () => {
  assert.equal(
    isLocalAuthBypassEnabled({ NODE_ENV: "production", AUTH_DISABLE: "true" }),
    false,
  );
});
