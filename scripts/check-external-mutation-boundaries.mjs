#!/usr/bin/env node

import { readFileSync } from "node:fs";

const FILES = {
  safety: "workers/backend/src/external-mutation-safety.ts",
  pancake: "workers/backend/src/pancake-order-client.ts",
  hitpay: "workers/backend/src/hitpay.ts",
  payment: "workers/backend/src/pancake-payment-attempts.ts",
  resend: "workers/backend/src/resend.ts",
  notification: "workers/backend/src/jobs.ts",
  cartRecovery: "workers/backend/src/cart-abandonment.ts",
};

function has(source, fragment) {
  return source.includes(fragment);
}

export function checkExternalMutationBoundaries(sources) {
  const failures = [];
  const safety = sources.safety ?? "";
  const pancake = sources.pancake ?? "";
  const hitpay = sources.hitpay ?? "";
  const payment = sources.payment ?? "";
  const resend = sources.resend ?? "";
  const notification = sources.notification ?? "";
  const cartRecovery = sources.cartRecovery ?? "";

  for (const [name, source, fragments] of [
    ["Pancake order adapter", pancake, [
      'import { assertExternalMutationAllowed',
      'assertExternalMutationAllowed(env, "pancake")',
    ]],
    ["HitPay adapter", hitpay, [
      'import { assertExternalMutationAllowed',
      'assertExternalMutationAllowed(env, "hitpay")',
    ]],
    ["Payment orchestration", payment, [
      'assertExternalMutationAllowed(env, "hitpay")',
      "hasClaimedSandboxMutationOrderSlot(database, env)",
    ]],
    ["Resend adapter", resend, [
      'import { assertExternalMutationAllowed',
      'assertExternalMutationAllowed(input.safetyEnv, "resend")',
    ]],
    ["Notification delivery job", notification, [
      'assertExternalMutationAllowed(env, "resend")',
      '"https://api.resend.com/emails"',
    ]],
    ["Cart recovery sender", cartRecovery, [
      'assertExternalMutationAllowed(env, "resend")',
      "sendResendEmail({ safetyEnv: env",
    ]],
    ["External mutation safety policy", safety, [
      'provider === "logistics"',
      '"logistics_external_mutation_not_approved"',
      '"production_logistics_adapter_not_approved"',
    ]],
  ]) {
    for (const fragment of fragments) {
      if (!has(source, fragment)) failures.push(`${name} is missing required guard: ${fragment}`);
    }
  }

  if (/fetch\s*\(/u.test(safety)) failures.push("External mutation safety policy must not perform provider I/O");
  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sources = Object.fromEntries(Object.entries(FILES).map(([name, path]) => [name, readFileSync(path, "utf8")]));
  const failures = checkExternalMutationBoundaries(sources);
  if (failures.length > 0) {
    console.error(JSON.stringify({ ok: false, failures }, null, 2));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ ok: true, guardedAdapters: ["pancake", "hitpay", "resend", "notification", "cart-recovery"], logistics: "fail-closed" }));
}
}
