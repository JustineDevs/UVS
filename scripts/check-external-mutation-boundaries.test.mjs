import test from "node:test";
import assert from "node:assert/strict";
import { checkExternalMutationBoundaries } from "./check-external-mutation-boundaries.mjs";

const valid = {
  safety: 'if (provider === "logistics") return "logistics_external_mutation_not_approved"; if (provider === "logistics") return "production_logistics_adapter_not_approved";',
  pancake: 'import { assertExternalMutationAllowed } from "./external-mutation-safety.ts"; assertExternalMutationAllowed(env, "pancake");',
  hitpay: 'import { assertExternalMutationAllowed } from "./external-mutation-safety.ts"; assertExternalMutationAllowed(env, "hitpay");',
  payment: 'assertExternalMutationAllowed(env, "hitpay"); hasClaimedSandboxMutationOrderSlot(database, env);',
  resend: 'import { assertExternalMutationAllowed } from "./external-mutation-safety.ts"; assertExternalMutationAllowed(input.safetyEnv, "resend");',
  notification: 'assertExternalMutationAllowed(env, "resend"); fetch("https://api.resend.com/emails");',
  cartRecovery: 'assertExternalMutationAllowed(env, "resend"); sendResendEmail({ safetyEnv: env });',
};

test("accepts guarded provider adapters and fail-closed logistics", () => {
  assert.deepEqual(checkExternalMutationBoundaries(valid), []);
});

test("rejects a provider adapter with its guard removed", () => {
  const failures = checkExternalMutationBoundaries({ ...valid, hitpay: "export async function createHitPayPaymentRequest() { return fetch(url); }" });
  assert.ok(failures.some((failure) => failure.includes("HitPay adapter")));
});

test("rejects provider I/O added to the safety policy", () => {
  const failures = checkExternalMutationBoundaries({ ...valid, safety: `${valid.safety} fetch(url);` });
  assert.ok(failures.some((failure) => failure.includes("must not perform provider I/O")));
});

test("rejects a notification job that bypasses the Resend safety guard", () => {
  const failures = checkExternalMutationBoundaries({ ...valid, notification: 'fetch("https://api.resend.com/emails");' });
  assert.ok(failures.some((failure) => failure.includes("Notification delivery job")));
});
