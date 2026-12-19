# Safe in-app commerce stress testing

Status: safety contract and local-simulated lifecycle are implemented and verified; provider/sandbox mutation remains gated pending explicit sandbox credentials and cleanup proof.

## Decision

Use a bounded, test-owned commerce lane for browser stress tests. The browser may exercise the same customer UI and route contracts as production, but its order side effects must terminate at a local deterministic adapter or an explicitly named sandbox tenant. A test run must fail closed when its target, credentials, organization, or order mode is missing or points at production.

The implemented harness provides read-only/full-journey and local-simulated verification. Sandbox mutation is an explicit follow-on lane; production order creation is never enabled by default, and the harness never relies on the currently open browser session as test state.

## Current evidence and gap

The local-simulated lifecycle is implemented and verified without provider mutation. With both `UVS_E2E_LOCAL=1` and `UVS_STRESS_PROFILE=local-simulated`, the Worker uses a process-scoped deterministic adapter for idempotent create/replay, authenticated order visibility, and bounded/replay-safe cancellation. The browser flow covers authenticated session, profile status, catalog/PDP, checkout, order confirmation, account order detail, cancellation, and refreshed cancelled state. The adapter is intentionally not a production persistence model; the test runner keeps the Worker alive for the complete flow.

- `scripts/stress-test/tools/run-e2e.js` owns Playwright lifecycle, bounded workers, runtime logs, and local stack reuse checks.
- `playwright.config.ts` starts a local Wrangler Worker and storefront and forwards `UVS_E2E_LOCAL` into the web process.
- `wrangler.jsonc` sets `PANCAKE_ORDER_CREATION_ENABLED=false` for the `dev` environment and `true` for `production`.
- `apps/web/src/app/api/checkout/pancake-order/route.ts` sends authenticated order requests to the Worker and requires an idempotency key.
- `workers/backend/src/pancake-order.ts` blocks order creation unless `PANCAKE_ORDER_CREATION_ENABLED=true`, then calls Pancake and returns the external order ID for the authenticated account order route.
- `scripts/stress-test/e2e/flows/full-commerce-journey.spec.ts` proves health, catalog/PDP/add-to-bag, and checkout shell.
- `scripts/stress-test/e2e/flows/local-simulated-lifecycle.spec.ts` proves the bounded Auth → Profile → Checkout → Order → Tracking → Cancel lifecycle in the local-only profile. The onboarding route is covered by the profile-complete gate; an incomplete-profile onboarding mutation remains a separate production UX test concern.

Therefore local-simulated is now an end-to-end commerce stress harness; sandbox mutation and production preflight remain separate release gates.

## HLD

```text
Playwright / in-app browser
        |
        | same-origin UI + route contracts
        v
Next storefront (test-owned process, isolated port)
        |
        | API_URL is asserted to test Worker origin
        v
Wrangler Worker (local `dev` or named sandbox)
        |
        +--> deterministic commerce adapter (default: no external mutation)
        |       - quote
        |       - create idempotent test order
        |       - transition status
        |       - cancel test order
        |
        +--> sandbox Pancake adapter (explicit opt-in only)
                - dedicated organization/shop
                - sandbox credentials only
                - synthetic customer namespace

Test database/schema and storage state are isolated per run.
Production origins, production credentials, and production org ids are rejected.
```

### Environment profiles

| Profile | Browser | Worker | Order side effect | Allowed in CI |
|---|---|---|---|---|
| `local-readonly` | local storefront | local Worker | none; order route returns disabled | yes |
| `local-simulated` | local storefront | local Worker | deterministic in-memory/test-db order | yes |
| `sandbox-mutation` | local or preview storefront | named sandbox Worker | sandbox Pancake order, idempotent and cleaned up | opt-in |
| `production-preflight` | production build artifact in isolated process | no production commerce writes | health/config/route/security checks only | yes |
| `production-mutation` | production | production Worker | forbidden to automated stress tests | no |

The profile is one immutable run value, not a collection of ad-hoc booleans. The runner must print it and the Worker must expose a redacted effective-target diagnostic for assertions.

## LLD

### Run contract

Every run receives:

```ts
type StressRunContext = {
  runId: string;                 // UUID, propagated as x-uvs-test-run
  profile: "local-readonly" | "local-simulated" | "sandbox-mutation" | "production-preflight";
  storefrontOrigin: string;
  workerOrigin: string;
  organizationId: string;
  customerEmail: string;         // synthetic namespace only
  allowExternalMutation: boolean;
  maxTransitions: number;       // bounded; default 12
  deadlineMs: number;            // bounded; default 120_000
};
```

The runner rejects a profile when:

1. the storefront or Worker origin is public production while mutation is enabled;
2. the organization id is a known production id or missing for sandbox mutation;
3. production-looking credentials are present in a local/simulated profile;
4. `allowExternalMutation=true` without `profile=sandbox-mutation` and an explicit CI/manual opt-in;
5. a required test namespace, cleanup policy, or deadline is absent.

### State machine

```text
ANONYMOUS
  -> AUTHENTICATED
  -> PROFILE_INCOMPLETE
  -> PROFILE_COMPLETE
  -> CART_READY
  -> QUOTE_READY
  -> SUBMITTING
  -> ORDER_CREATED
  -> ORDER_VISIBLE
  -> CANCELLATION_REQUESTED
  -> CANCELLED

Any state -> FAILED (terminal for this run)
SUBMITTING -> ORDER_CREATED only once for one idempotency key
ORDER_CREATED -> ORDER_VISIBLE only after the authenticated order projection is available
ORDER_VISIBLE -> CANCELLED only after an authorized cancel transition
```

The browser flow must assert each transition and its guard, not merely the final URL. Retry is allowed only for safe reads and the same idempotency key. A second submit with the same key must return the original synthetic/sandbox order; a changed request body with the same key must be rejected.

### Required journey scenarios

1. Auth: create/use a synthetic test identity; assert session ownership and logout invalidation.
2. Onboard: complete profile/address with deterministic data; assert profile status changes from incomplete to complete.
3. Profile: reload and verify the same profile/address; assert no cross-run data is visible.
4. Checkout: add a known mapped variant, quote, verify server totals, accept terms, and assert submit is enabled only when prerequisites are complete.
5. Order: submit once with a run-scoped idempotency key; assert confirmation, external order id, and authenticated account redirect are returned.
6. Order status: open the account order detail, assert only that customer’s order is visible, and exercise status refresh.
7. Cancel: request cancellation once, assert the terminal cancellation state, and assert repeated cancellation is idempotent.
8. Failure matrix: expired session, stale quote, unavailable variant, duplicate submit, timeout/retry, unauthorized order detail, and cancellation after a terminal provider state.

### Adapter boundary

The storefront and Worker route contracts stay unchanged. Provider side effects are selected behind the Worker’s commerce adapter:

- `deterministic`: stores a run-scoped order aggregate in the test database and emits synthetic status events.
- `pancake-sandbox`: calls Pancake only when the environment contract has passed; maps the response into the same order/account-status state model.
- `disabled`: returns a stable `order_creation_disabled` response and records an audit event.

The adapter returns a typed result containing `orderId`, `status`, and `externalMutationId`. Raw provider credentials and customer PII never enter browser logs or artifacts.

### Isolation and cleanup

- Use a unique `runId` for every customer, idempotency key, order namespace, and artifact directory.
- Use one Playwright storage state per run; never reuse the user’s open in-app browser cookies.
- Use a test organization/database schema for simulated and sandbox runs.
- Cleanup is `finally`-scoped and bounded: cancel eligible sandbox orders, delete synthetic profile data, then emit a cleanup result.
- If cleanup cannot prove completion, the run is failed and production promotion is blocked.

### Deadlock and loop controls

- One workflow owner per run; no test may invoke another workflow recursively.
- Every network action has a timeout and retry budget.
- Every state transition has a maximum count and monotonic transition check.
- Polling uses deadline + backoff and stops on terminal states; no unbounded `while(true)` loops.
- Cross-test state is prohibited. Parallel workers use disjoint run namespaces; the lifecycle scenario itself is serial.

## Release gates

The existing repository gate fields remain authoritative. The commerce stress gate adds evidence, not a new release-state family:

- `idea_status=CLEAR`: scope is the lifecycle above.
- `architecture_status=APPROVED`: this document reviewed.
- `evidence_status=VERIFIED`: all required scenario results and artifacts exist.
- `logic_status=GREEN`: state machine, retries, and cleanup checks pass.
- `security_status=GREEN`: target, auth, tenant, PII, and mutation guards pass.
- `experience_status=GREEN|WAIVED`: browser journey has no stuck loops or ambiguous terminal states.

Production promotion remains blocked when any critical scenario is skipped, when the runner cannot identify its target, when order creation is enabled outside `sandbox-mutation`, or when cleanup is incomplete.

## Phased implementation

### Phase 1 — safety contract (implemented)

- Implemented typed run-profile resolution with fail-closed target assertions.
- Implemented Worker diagnostics and local target isolation.
- Implemented owned Playwright/Wrangler lifecycle and run-scoped local state.
- Verified negative tests proving local runs cannot call production origins or create Pancake orders.

### Phase 2 — simulated lifecycle (implemented)

- Implemented the deterministic adapter and isolated test namespace.
- Implemented the serial Auth → Profile → Checkout → Order → Tracking → Cancel workflow.
- Verified bounded transitions, idempotent cancellation, authenticated order visibility, and local security boundaries.

### Phase 3 — sandbox mutation

- Add explicit sandbox credentials and tenant allowlist checks.
- Run the same workflow against a sandbox tenant with cleanup verification.
- Capture provider correlation ids and reconcile the resulting status without exposing secrets.

### Phase 4 — production preflight

- Run the built artifact with production-like configuration but disabled writes.
- Verify route health, auth boundaries, target configuration, webhook/read projections, and rollback readiness.
- Do not enable production order creation from the stress harness.

## Remaining gates

- A sandbox Pancake credential set, dedicated sandbox tenant, and independently verified cleanup run are still required before provider mutation can be enabled.
- The public storefront domain now redirects to the canonical Vercel host and serves the UVS storefront; repeat the canonical-host smoke after DNS or Vercel changes.
- Production order creation remains intentionally excluded from automated stress tests.

## Exact next trigger

Proceed to the sandbox evidence lane only after a dedicated non-production Pancake tenant and cleanup authority are available; otherwise keep production-preflight read-only and continue public-domain verification.

## Upstream evidence

- Playwright supports test-scoped fixtures and a managed `webServer`, which matches the proposed run fixture and owned local stack: [fixtures](https://playwright.dev/docs/test-fixtures), [web server](https://playwright.dev/docs/test-webserver).
- Wrangler supports separate named environments and environment-specific variables; secrets should be supplied through local secret files or secret bindings rather than committed configuration: [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/), [environment variables](https://developers.cloudflare.com/workers/configuration/environment-variables/).

## Lane review record

### `$arch` — APPROVED WITH BLOCKERS

The boundary is compatible with the current monorepo: Playwright owns the browser/process lifecycle, the Next route remains the same-origin auth boundary, and the Worker remains the only provider boundary. The missing adapter/profile contract is the smallest implementation seam.

### `$sage` — VERIFIED FOR EXISTING STACK

No new test framework or provider SDK is proposed. The recommendation reuses the repository’s existing Playwright runner, fixtures, Wrangler named environments, and Worker adapter. Upstream documentation confirms the lifecycle primitives and environment separation. No evidence supports using production credentials for stress tests, so that path is explicitly rejected.

### `$flow` — VERIFIED FOR LOCAL-SIMULATED

The requested local lifecycle has a single serial path, bounded transitions, monotonic state, and idempotent cancellation. Sandbox/provider mutation is intentionally outside this green local gate.

### `$vet` — VERIFIED FOR LOCAL TARGET GUARD

The material risk is accidental provider mutation through inherited `API_URL`, credentials, organization ids, or a manually running browser/server. The runner rejects public production origins for local profiles, requires an explicit sandbox profile for external mutation, and asserts order creation mode in both the runner and Worker. Browser artifacts must redact identity and provider secrets.

### `$vibe` — GREEN FOR LOCAL-SIMULATED

The harness exposes one explicit command per profile, prints the selected target and mutation mode, and produces terminal failure reasons instead of silently treating lifecycle steps as complete. Read-only, simulated, and sandbox mutation remain visibly distinct.

### `$build` — READY FOR SANDBOX EVIDENCE

The local safety contract and simulated lifecycle are complete. Implementation of provider mutation must remain gated until sandbox credentials, target ownership, and cleanup evidence exist.

## Verification record

- `pnpm test:stress-safety`: 8 tests passed, including profile rejection, explicit sandbox opt-in, production-preflight read-only behavior, lifecycle monotonicity, terminal retry prevention, and transition budget.
- Playwright configuration listing loaded successfully with the guard enabled.
- Existing local read-only browser baseline: 3 tests passed in 19.9 seconds.
- In-app browser inspection confirmed the active storefront is `http://localhost:3000/`; no provider or production origin was used.
- The runner’s normal command was refused while a separate user-owned `pnpm dev` session held the runtime lock; the existing local process was reused without stopping it.
