# ADR Plan PH-26 — CI_STRICT_E2E in release gate

| Field | Value |
|-------|--------|
| **Status** | Superseded (the referenced workflow was removed during the unified `apps/web` migration) |
| **Checklist #** | 26 |
| **Tier** | T6 Release gate |

## Context

`scripts/stress-test/e2e/helpers/checkout.ts` skips PSP tests when credentials are missing unless strict mode is on. The former `.github/workflows/e2e-release-gate.yml` set `CI_STRICT_E2E: "1"`, but that workflow was removed during the unified `apps/web` migration. The active `.github/workflows/release-gate.yml` runs the static and logic release gate only; it does not run `pnpm test:e2e:critical` by default. The current risk is therefore explicit: browser release proof can be omitted unless the critical suite is run separately with strict prerequisites.

## Historical decision

Any workflow that asserts release readiness for checkout must set strict mode or explicitly document why it intentionally allows skips. This remains the policy, but the former E2E workflow is no longer active.

## Concrete plan

1. Grep `.github/workflows` for `test:e2e` and verify `CI_STRICT_E2E` parity.
2. Add a replacement browser gate only after its local fixtures and runtime prerequisites are provisioned deterministically.
3. Document in `docs/validation-truth-matrix.md` whether the active release workflow runs browser proof.

## Acceptance criteria

- No active workflow silently runs checkout E2E without strict flag unless named "optional".
- The release workflow must not claim browser proof while it runs only `pnpm release-gate`.

## Rollback

Remove strict flag only during emergency pipeline unblock; restore immediately after.
