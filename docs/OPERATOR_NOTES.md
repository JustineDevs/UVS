# Operator notes

## Environment changes

- Preview lifecycle smoke is manual-only and runs only from the `dev` branch against organization `uvs-preview` and Pancake shop `1943092442`.
- The Preview smoke workflow requires the environment-scoped secret `STOREFRONT_PREVIEW_CRON_SECRET`, variable `PANCAKE_PREVIEW_WAREHOUSE_ID`, and secret `PANCAKE_PREVIEW_API_KEY`.
- The workflow always sets `PANCAKE_ORDER_CREATION_ENABLED=false`; the disposable lifecycle workflow deletes/hides its generated fixtures during cleanup. The separate `pancake-preview-fixtures.yml` workflow is also manual-only, dev-only, and retains exactly 100 `UVS-SMOKE-FIXTURE-*` products with 5 variations each for interactive testing.
- A green POS mutation is never sufficient by itself: the hosted Preview catalog must return the generated prefix after reconciliation. The current live recheck finds the 100/500 POS fixtures, but the Preview Worker returns `503 pancake_catalog_stale`; treat that as an integration failure until the reviewed Worker is redeployed and reconciliation succeeds.
- `.github/workflows/github-governance-audit.yml` checks `main` and `dev` daily through the GitHub API. It fails if required conversation resolution, strict safety checks, linear history, admin enforcement, or no-force-push/no-delete protections drift.
- The local projection check is `pnpm smoke:pancake:preview:projection` and requires `.env.local` Preview `APP_DB_URL` and `PANCAKE_POS_API_KEY`. It never targets Production identifiers.
- The one-order payment canary is `.github/workflows/pancake-sandbox-commerce-canary.yml`. It requires a separate `preview-sandbox` environment, the dedicated `uvs-backend-preview-sandbox` Worker, `INTERNAL_API_KEY`, and a short-lived `UVS_STRESS_SANDBOX_PERMIT`; it creates a sandbox gateway checkout and keeps logistics held. Do not point it at the normal Preview Worker, Production, or a permit that enables fulfillment.
- Provisioning the dedicated Worker requires a separate non-Production Hyperdrive/database binding. Its runtime must explicitly carry `APP_ENV=dev`, Preview tenant/shop identity, `PANCAKE_ORDER_CREATION_ENABLED=true`, HitPay sandbox origin, `UVS_STRESS_PROFILE=sandbox-mutation`, matching `UVS_STRESS_SANDBOX_ORGANIZATION_ID`/`UVS_STRESS_SANDBOX_SHOP_ID`, and the logistics verification flag. Reusing the normal Preview database or Worker is prohibited.
- The isolated Worker provisioning workflow is `.github/workflows/pancake-sandbox-worker-deploy.yml`. It runs only from `dev` in the `preview-sandbox` environment and requires `UVS_SANDBOX_APP_DB_URL`, the matching `UVS_SANDBOX_DB_HOST` environment variable, and a dedicated `UVS_SANDBOX_HYPERDRIVE_ID`; the generator rejects both existing Preview and Production Hyperdrive IDs. Provision the dedicated queues `uvs-commerce-preview-sandbox` and `uvs-commerce-preview-sandbox-dlq` in the same Cloudflare account first. The workflow deploys only `uvs-backend-preview-sandbox` and refuses to pass until readiness and catalog readiness are both true.

- `NEXT_PUBLIC_MAINTENANCE_MODE=false` keeps the storefront available. Direct `/maintenance` requests redirect to `/`.
- Set `NEXT_PUBLIC_MAINTENANCE_MODE=true` or `1` only during a real outage or planned maintenance window. The app then serves the maintenance UI with HTTP 503 and `Retry-After: 300`.
- Do not use public auth bypass flags in production. The auth code already rejects those bypasses when `NODE_ENV=production`.

## Deployment order

1. Deploy the route and policy changes.
2. Confirm the app starts with maintenance disabled.
3. Confirm Supabase and Worker readiness.
4. Confirm Pancake shop binding and catalog reads.
5. Run a test COD order in the approved test environment.
6. Confirm the order redirects to `/account/orders/[orderId]` and can be loaded by the owning account.
7. Confirm the order status transition and webhook path.
8. For Preview lifecycle smoke, configure the three environment-scoped values above, then manually dispatch `.github/workflows/pancake-preview-lifecycle-smoke.yml` from `dev`. Do not dispatch it from `main`.

## Required infrastructure actions

- Verify production `API_URL` points to the intended HTTPS Worker endpoint.
- Verify Supabase URL and publishable key are present and match the deployed project.
- Verify Pancake production credentials and shop binding are configured in the Worker, not exposed to the browser.
- After migrations, verify both `service_role` and publishable-key REST checks;
  migrations `148_supabase_service_role_grants.sql` and
  `149_supabase_client_role_grants.sql` restore privileges while preserving RLS.
- Verify cron and webhook secrets are set in the deployment environment.
- Verify Vercel or the hosting proxy forwards request IDs and does not cache private account/order pages.
- Keep Preview and Production on their separate Supabase projects. `APP_HYPERDRIVE` is the required application binding in each Worker environment; `APP_READ_REPLICA_HYPERDRIVE` is optional and must not be invented when no replica exists.
- Production is configured with organization `uvs-production`; the preflight intentionally rejects placeholders and test/local tenants.
- Preview and Production are independently bound to Pancake shops `1943092442` and `430189493` under `uvs-preview` and `uvs-production`, respectively; strict catalog smoke requires reconciled products in each environment.

## Verification checklist

Preview POS ↔ Storefront lifecycle:

```text
pnpm check:preview-lifecycle-workflow
pnpm check:preview-fixtures-workflow
pnpm smoke:pancake:preview:projection
manual lifecycle dispatch -> 100 products × 5 variations -> edit -> inventory=7 -> delete 1 -> reconcile -> Storefront parity -> hide remaining -> zero visible fixtures
manual fixture dispatch -> 100 retained products × 5 variations -> edit -> inventory=7 -> delete temporary fixture -> reconcile -> Storefront parity
```

Sandbox payment canary provisioning:

```text
configure preview-sandbox: UVS_SANDBOX_APP_DB_URL, UVS_SANDBOX_HYPERDRIVE_ID, provider secrets, and UVS_STRESS_SANDBOX_PERMIT
protected dev push or manual dispatch from dev -> pancake-sandbox-worker-deploy.yml -> readiness/catalog gate
manual dispatch from dev -> pancake-sandbox-commerce-canary.yml -> one sandbox gateway order, same-key replay, changed-payload rejection, logistics held
```

The sandbox Worker must use its own database and queue names. Reusing the normal Preview or Production Worker/database is a hard failure.

The run is not successful if the POS mutation passes but the Storefront projection does not contain the generated prefix. That is an integration failure, not a warning.

Catalog freshness enforcement:

```text
POS event/reconcile -> monotonic product + variation projection -> Storefront catalog
```

Delayed or untimestamped POS updates must not overwrite a newer projection. The
Worker now rejects that write at the SQL `ON CONFLICT` boundary; a catalog
endpoint returning `pancake_catalog_stale` is a required fail-closed outcome,
not an empty-catalog success.

```text
GET /                         -> 200
GET /checkout                 -> 200
GET /account/orders           -> authenticated flow or login redirect
GET /admin                    -> login redirect when unauthenticated
GET /api/health               -> 200 only when health contract is healthy
GET /maintenance              -> 307 to / when maintenance is disabled
GET /track                    -> 404
GET /errors/404               -> 404
GET /unknown                  -> 404
```

Preview Worker smoke (read-only):

```text
UVS_WORKER_SMOKE_URLS=https://uvs-backend-preview.pcg0255.workers.dev pnpm backend:worker:smoke
```

Add `UVS_REQUIRE_CATALOG_BINDING=1` after the Pancake shop binding is configured. Add
`UVS_REQUIRE_CATALOG_PRODUCTS=1` only after products are published for that shop.

When maintenance is enabled:

```text
GET /                         -> 503 with Retry-After: 300
GET /checkout                 -> 503 with Retry-After: 300
GET /maintenance              -> 503
GET /api/health               -> API-specific health response
```

## Rollback notes

- Roll back the route-policy deployment if normal public routes return 503 while maintenance is disabled.
- Keep the maintenance flag disabled during rollback unless the store is intentionally unavailable.
- Do not restore public tracking or generic `/errors/[code]` routes as a rollback shortcut. Those routes were removed because they did not represent the canonical order state or reliable HTTP protocol behavior.
