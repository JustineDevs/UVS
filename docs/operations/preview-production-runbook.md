# Preview / Production operator notes

This is the active environment contract. For the short index, see
[`../README.md`](../README.md). Do not use dated audit reports as deployment
configuration.

## Hard-test gate — 2026-12-26

Before declaring Preview customer or owner smoke testing green:

1. Confirm the Preview storefront can add the seeded release fixture to the
   bag and complete cart reconciliation without the refresh error.
2. Confirm `/readyz` on `https://uvs-backend-preview.pcg0255.workers.dev`
   reports `status=ok`, `database=true`, `catalog.ready=true`, and the expected
   deployed commit.
3. Confirm an authenticated admin can load Users, Roles & Permissions,
   Integration Health, and Runtime Settings. A rendered admin shell is not
   enough; generic `unavailable` responses mean the server-side bridge
   configuration is incomplete.
4. Keep order submission, payment, courier, and logistics writes disabled until
   the exact sandbox permit and provider boundary are independently verified.

The storefront code contains a Preview-only safety override to the canonical
Preview Worker, preventing missing, stale, or unrelated Vercel Preview
configuration from crossing the environment boundary. It does not replace the
required admin Supabase/JWT configuration. Production never uses this override.

The PR deployment alias passed the interactive cart gate on 2026-12-26. The
protected `preview.uvmusicstore.shop` custom domain still served the previous
deployment during that audit and therefore remains uncredited until it serves
the same revision and the owner/admin gate is repeated there.

Preview rate limits intentionally use the bounded per-instance fallback when
Upstash is absent. This keeps the isolated sandbox usable at zero infrastructure
cost and never changes Production: the Production deployment still fails closed
when the shared Upstash limiter is missing or unavailable.

## Environment separation

### Agreed deployment topology

- Production storefront: `https://uvmusicstore.shop/` (the canonical customer-facing site; HTTP should redirect here)
- Preview storefront: `https://preview.uvmusicstore.shop/` (isolated draft/editor surface; HTTP should redirect here)
- Production Supabase: the only database used by the production deployment
- Preview Supabase: a separate database used by local development and Preview deployments

The configured Worker bindings are `uvs-preview` / Pancake shop `1943092442`
for `dev`, and `uvs-production` / Pancake shop `430189493` for `production`.
Local development and Vercel Preview share the `dev` values; localhost is the
only intentional browser-origin override.

Set `NEXT_PUBLIC_SITE_URL`/`NEXT_PUBLIC_STOREFRONT_URL` to the Production origin
in Production, and to the Preview origin in Preview/development. Do not point a
Preview build at the Production Supabase URL. Keep the two Supabase projects'
credentials in separate deployment secret stores and run migrations against the
target project only.

Production must contain only published delivery credentials plus the server-only secrets required to verify preview sessions and CMS webhooks. Preview must use a separate deployment and separate CMS read-draft credential. The application signs short-lived preview tickets with `CMS_PREVIEW_SESSION_SECRET`; it does not expose draft credentials to the browser. Do not prefix draft tokens or service credentials with `NEXT_PUBLIC_`.

Required deployment values to add before external preview use:

- `CMS_PREVIEW_SESSION_SECRET` — separate server-only signing secret in Preview and Production; never committed.
- `CMS_PREVIEW_ORIGINS` — exact editor origins allowed to embed the preview; this is also the CSP `frame-ancestors` source.
- `CMS_WEBHOOK_SECRET` — separate CMS publish webhook secret.
- `CMS_PREVIEW_BASE_URL` / `NEXT_PUBLIC_CMS_PREVIEW_BASE_URL` — protected Preview Storefront origin. The public variant contains only the origin, never a token or credential, and is used by the CMS editor to target the isolated preview deployment.
- `CMS_PRODUCTION_BASE_URL` — public Production Storefront origin.

Use separate environment stores for the two deployments. Production may contain
only published delivery configuration plus its own signing/webhook secrets;
Preview may contain draft access and the Preview origin. Never copy a draft API
token into `.env.production`, and never expose `CMS_PREVIEW_SESSION_SECRET` or
`CMS_WEBHOOK_SECRET` through a `NEXT_PUBLIC_*` variable. The checked-in
`.env.example` contains explicit `PREVIEW_*` and `PRODUCTION_*` Supabase
credential blocks. Copy the Preview values to the runtime names in `.env.local`
and the Production values to the runtime names in `.env.production`; never
place both projects under the same runtime key in one dotenv file.

The current repository uses `DEFAULT_ORGANIZATION_ID` and the existing staff/RBAC controls for its DB-backed CMS. Keep that tenant scope aligned in both deployments.

Before a deployment, run `pnpm check:supabase-environment` with a local `.env.preview` containing the real Preview project URL. To audit the current checkout's local development file against Production, run `pnpm check:supabase-environment -- --local`. The check fails when either URL is missing, when both environments resolve to the same Supabase project, or when an environment's `APP_DB_URL` belongs to a different project than its Supabase API URL.

Local development has two deliberate tenant scopes: the web app may use the local E2E CMS tenant, while the local Worker must use `uvs-preview` against the Preview Supabase project. `scripts/dev-worker-first.mjs` enforces the Worker override so `.env.local` cannot accidentally make local catalog, checkout, or reconciliation calls target the CMS-only tenant.

## Deployment order

1. Configure the target GitHub Actions environment with its own `APP_DB_URL` secret; never reuse the other environment's connection string.
2. Dispatch `.github/workflows/worker-deploy.yml` from `dev` for `preview` or from `main` for `production`; the workflow runs the release gate before touching secrets, validates bindings, applies and verifies the target Worker migration, then deploys and smoke-tests that Worker.
3. Deploy Production with only delivery/public configuration.
4. Deploy Preview with draft access, no-store, noindex, and editor access control.
5. Register CMS webhooks for publish, unpublish, and archive with the production invalidation endpoint.
6. Run the verification checklist below before exposing the CMS Preview URL.

For a Vercel-protected Preview, the GitHub Actions `preview` environment must
also contain `VERCEL_AUTOMATION_BYPASS_SECRET`. The release gate uses the
secret only in the `x-vercel-protection-bypass` header when checking
`/api/health/sop`; an absent or invalid secret must fail the gate. This keeps
Preview access protected while allowing automated Storefront↔Worker proof.

## Verification checklist

- A public request without a preview marker returns published content only.
- A draft preview request returns draft content only and has `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`.
- An expired/invalid preview token returns not found, never published fallback content.
- Preview pages are absent from sitemap and have noindex metadata/header.
- `content.publish` revalidates only affected paths/tags and is idempotent on duplicate event IDs.
- `content.unpublish` removes the public page after invalidation.
- `content.archive` removes the public page and leaves no stale cached representation.
- A live iframe accepts messages only from the configured editor origin.
- A slow or failed Pancake catalog request is shown as unavailable, not “zero products”.
- Production bundles contain no draft API token or preview secret.

## Rollback notes

If preview rendering fails, disable the Preview deployment or remove its DNS entry; do not point Production at the draft API. If revalidation misbehaves, disable the CMS webhook and use the existing internal invalidation endpoint manually for affected routes. Revoke and rotate the CMS preview/webhook secrets after any suspected leak.

## Current known gap

This repository currently has a DB-backed custom CMS, not the SaaS CMS adapter topology shown in the reference. The signed preview-session endpoint, cross-origin bootstrap handshake, and authenticated webhook adapter are implemented locally. The remaining work is deployment configuration: keep the two deployment environments' secret stores and access controls separate, and register the CMS lifecycle webhooks. The Worker names, organization IDs, Pancake shop IDs, and HitPay endpoints are declared in `wrangler.jsonc`; do not replace them with values copied from older reports.

## Preview commerce smoke test

The repository includes a manual-only, preview-only lifecycle test:

```text
.github/workflows/pancake-preview-lifecycle-smoke.yml
```

For interactive POS and Storefront testing, use the separate manual workflow:

```text
.github/workflows/pancake-preview-fixtures.yml
```

It must be dispatched from `dev` using the `preview` GitHub environment. That
environment must provide `PANCAKE_POS_API_KEY`, `CRON_SECRET`, and the non-secret
`PANCAKE_PREVIEW_WAREHOUSE_ID` variable. The runner refuses production tenant or
shop identities, refuses enabled order creation, requires explicit mutation
opt-in, and preflights the hosted Preview Worker before creating any POS
fixtures. Each run creates 100 products with 500 variations, edits the products,
updates all variation inventory to 7, verifies the POS inventory response and
Storefront projection, then deletes one generated product, hides the remaining
99 product IDs during cleanup and verifies that the fixtures are no longer
listed. The persistent fixture workflow uses the reserved
`UVS-SMOKE-FIXTURE-*` prefix, retains 100 products and 500 variations for
interactive testing, and re-runs edit/inventory/delete checks on every manual
dispatch. Persistent fixtures never enable order creation.

For order-path sandbox testing, the permit is acquired before saga creation or
inventory reservation. `logisticsMode: "held"` means courier mutation is
forbidden; it is the only accepted mode until a separately
approved logistics sandbox adapter and endpoint allowlist exist. No permit can
authorize a future logistics adapter to write externally. The current local stress suite keeps logistics
provider-free and verifies that checkout does not create courier shipments.

If the runner reports `preview_reconcile_preflight_failed` with HTTP 401, no POS
fixtures were created by that run: the Preview Worker's cron secret does not
match the GitHub Preview environment. Rotate or synchronize the Preview secret
outside the repository, then rerun the workflow. Do not bypass the authorization
check or point the runner at Production.

For local development, set `UVS_PREVIEW_SMOKE_LOCAL_PROJECTION=1` when running
`pnpm smoke:pancake:preview:lifecycle`; add `UVS_PREVIEW_SMOKE_PERSIST=1` only
when you intentionally want the reusable fixture catalog. This uses the local Preview database and
the checked-out Worker projection code, not the hosted cron secret, and still
requires the same exact dev tenant/shop and explicit mutation opt-in.
