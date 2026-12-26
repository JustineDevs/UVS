# Commerce integration safety and stress model

The test system has three intentionally different modes. A local URL is not
itself an authorization to write to a provider.

## Modes

| Mode | Storefront/Worker | POS order writes | Payment writes | Email writes | Purpose |
| --- | --- | --- | --- | --- | --- |
| `local-readonly` | localhost only | blocked | blocked | blocked | catalog, auth, API, and security stress |
| `local-simulated` | localhost only | simulated in the local commerce path | simulated HitPay state | blocked | full Storefront checkout and lifecycle without provider side effects |
| `sandbox-mutation` | explicitly named sandbox runtime | allowed only after exact org/shop match and logistics boundary verification | allowed only after the same sandbox gate | blocked in local runtimes | one-provider canary and bounded mutation tests; logistics remains held |
| `production-preflight` | production origins | blocked | blocked | blocked | production read-only readiness checks |

## Hard safety invariants

- Local or development runtimes cannot make external mutations unless the
  profile is `sandbox-mutation` and `UVS_STRESS_ALLOW_EXTERNAL_MUTATION=1`.
- An undeclared runtime is denied; external adapters require an explicit
  `APP_ENV`.
- Sandbox mutation requires both `UVS_STRESS_SANDBOX_ORGANIZATION_ID` and
  `UVS_STRESS_SANDBOX_SHOP_ID`; each must exactly match the runtime's
  `DEFAULT_ORGANIZATION_ID` and `PANCAKE_SHOP_ID`.
- Sandbox mutation also requires `UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED=1`.
  This is an explicit assertion that fulfillment is held inside UVS. A POS or
  payment sandbox is not sufficient to authorize a courier-side write, and this
  Worker currently has no approved direct logistics mutation adapter.
- Sandbox mutation additionally requires `UVS_STRESS_SANDBOX_PERMIT` as a
  short-lived JSON permit. It must bind the exact organization and shop, use
  `paymentMode: "sandbox"` and `logisticsMode: "held"`,
  set `fulfillmentEnabled: false`, use `orderPrefix: "UVS-TEST-"`, allow only
  one order, and expire within 24 hours. The checkout adapter enforces the
  `UVS-TEST-` prefix too.
- `local-simulated` refuses `PANCAKE_ORDER_CREATION_ENABLED=true` in the stress
  runner. The adapter guard also refuses a direct provider call, so stale env
  values cannot bypass the runner.
- Every Resend delivery path is covered by the same guard: cart recovery,
  back-in-stock notifications, campaign delivery, and queued order
  notifications cannot contact Resend from a local or stress runtime.
- Production is never a valid target for `local-readonly`, `local-simulated`,
  or `sandbox-mutation`; any stress profile is denied write access in
  production.
- Direct logistics mutation is denied in Production because Pancake POS is the
  approved logistics bridge and this Worker has no reviewed direct courier
  adapter. A future adapter must add its own provider contract and canary gate.
- Inventory reads and reconciliation use a tenant- and shop-scoped projection;
  storefront availability is computed from projected stock and reservations.

## Verification layers

The bounded local contract suite is:

```sh
pnpm test:commerce:safety
```

It runs POS catalog/inventory projection, checkout, payment, webhook,
fulfillment-state, COD/logistics-ledger, and local simulation tests with
external mutation disabled by default.

1. Run the local simulated lifecycle and inventory projection tests. These prove
   Storefront behavior, payment state transitions, idempotency, cancellation,
   and POS-to-Storefront inventory mapping without provider writes.
2. Run a bounded sandbox canary with a dedicated Pancake shop and organization.
   Create one `UVS-TEST-*` order, verify the POS read-back and webhook/status
   projection, verify payment behavior in the payment sandbox, and stop before
   any fulfillment action. Direct logistics mutation is rejected until a
   separate courier sandbox adapter and endpoint allowlist exist.
3. Run production-preflight as read-only. Never use production credentials for
   a stress mutation.

The repository currently contains a logistics ledger and fulfillment status
projection, but that is not proof of a real courier-side sandbox. Real
logistics testing remains gated on a separately confirmed non-production
courier/POS configuration.

The repository now includes the guarded canary workflow:

```text
.github/workflows/pancake-sandbox-commerce-canary.yml
```

It is manual-only, restricted to `dev`, requires the `preview-sandbox` GitHub
environment and the dedicated `uvs-backend-preview-sandbox` Worker, consumes a short-lived one-order permit, creates a sandbox
gateway checkout from the retained Preview fixture catalog, and explicitly
requires `logisticsMode: "held"` with `fulfillmentEnabled: false`. It does not
claim to test a courier-side sandbox. Before passing, it replays the same
checkout with the same idempotency key and requires the identical order and
checkout URL, preventing a provider-side duplicate from being treated as a
successful canary. It also submits a changed payload with that key and requires
`409 idempotency_key_reused`. The static contract is checked by
`pnpm check:sandbox-canary-workflow`.
