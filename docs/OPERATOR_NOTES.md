# Operator notes

## Environment changes

- Preview lifecycle smoke is manual-only and runs only from the `dev` branch against organization `uvs-preview` and Pancake shop `1943092442`.
- The Preview smoke workflow requires the environment-scoped secret `STOREFRONT_PREVIEW_CRON_SECRET`, variable `PANCAKE_PREVIEW_WAREHOUSE_ID`, and secret `PANCAKE_PREVIEW_API_KEY`.
- The workflow always sets `PANCAKE_ORDER_CREATION_ENABLED=false`; its POS catalog mutations are generated fixtures only and are deleted/hidden during cleanup.
- The local projection check is `pnpm smoke:pancake:preview:projection` and requires `.env.local` Preview `APP_DB_URL` and `PANCAKE_POS_API_KEY`. It never targets Production identifiers.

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
pnpm smoke:pancake:preview:projection
manual GitHub dispatch -> 100 products × 5 variations -> edit -> inventory=7 -> delete 1 -> reconcile -> Storefront parity -> hide remaining -> zero visible fixtures
```

The run is not successful if the POS mutation passes but the Storefront projection does not contain the generated prefix. That is an integration failure, not a warning.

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
