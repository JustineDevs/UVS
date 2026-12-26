# Executive production audit

> **Evidence status — mixed historical/current.** The dated audit entries below
> preserve their original context. The active production verdict is the
> `check:deployed-health-contract` result and the current deployment runbook;
> do not treat an older smoke result as proof that the hosted deployment is
> current.

> **Superseding live recheck — 2026-12-22.** Preview POS and the hosted
> Preview Worker now agree on 100 `UVS-SMOKE-FIXTURE-*` products and 500
> variations at quantity 7. The Worker `/readyz` endpoint is HTTP 200 with
> `catalog.ready=true`; the catalog endpoint is HTTP 200. No Production
> mutation was performed.

Scope: Next.js storefront route behavior, proxy selection, authentication and onboarding guards, maintenance/error protocol surfaces, account-order ownership, API boundary protections, stale route inventory, and the existing automated test surface.

## Current verification update — 2026-12-22

The corrected Preview lifecycle is green at the maximum bounded profile:
the persistent Preview fixture lane now contains 100 POS products and 500
variations; all products were edited and all variations were set to quantity 7;
one temporary product was created and deleted; and the local Preview
database-backed Storefront projection reconciled to 100 products and 500
variations. An independent POS read confirmed the same 100/500 counts and
quantity 7. Production was not mutated.

The latest hosted read-only check confirms the Preview Worker readiness and
catalog contracts together: `/readyz` is HTTP 200, `catalog.ready=true`, and
the catalog endpoint returns 100 products and 500 variations at quantity 7.
Production remains fail-closed because its deployed Worker has not yet been
updated to the reviewed readiness contract.

The persistent lifecycle was rerun against the approved Preview POS shop
`1943092442` using its read-only-discovered warehouse
`576e2dab-db11-4959-bbfb-7f8759a05b91`: POS now independently reports 100
fixture products and 500 variations at quantity 7, and the local projection
smoke returns the same 100/500 shape. The remote inventory-parity check also
passes with no missing, extra, quantity, product, availability, duplicate, or
invalid-quantity drift. The payment/logistics canary remains correctly blocked:
the Preview POS currently reports no configured pages, and the dedicated
sandbox Worker/permit are not provisioned, so no payment or logistics mutation
was attempted.

The storefront has a real route-policy layer in `apps/web/src/proxy.ts` with separate storefront and admin policies. Account order reads are customer-scoped, admin mutations use request IDs and idempotency checks, maintenance uses HTTP 503 semantics when enabled, and legacy public tracking is no longer a live route.

The production Supabase, Hyperdrive, Worker, and Pancake catalog paths were
smoke-tested in both isolated environments during the recorded audit. Current
release proof additionally requires the deployed commit/configuration contract
and a real customer checkout/provider webhook cycle; a successful HTTP 200 from
an older Worker is not sufficient.

Both separated Supabase projects now have identical application migration state:
149 platform migrations are applied with no pending files, and the Worker payment
ledger migration `001_worker_payment_ledger.sql` is applied and schema-verified
in both Preview and Production.

## Current hard-test findings — 2026-12-26

### 21. Preview storefront could target the retired sandbox Worker

- Severity: High (Preview availability; Production not affected)
- Evidence: the live Preview customer flow could add the seeded
  `UVS-RELEASE-CATALOG-FIXTURE` (`58-1`) to the bag, but cart reconciliation
  returned the generic refresh error. The canonical Preview Worker directly
  reconciled the same visible line with HTTP 200, `availableQuantity=5`, and a
  PHP 100 total. The merged Worker deployment is healthy at commit
  `53f612ab`; the storefront failure required separating Worker targeting from
  the Vercel-side rate-limit failure below.
- Fix applied in this pass: `workerApiBaseUrl()` now uses the canonical
  `uvs-backend-preview` Worker for every Vercel Preview request, regardless of
  a missing, stale, or unrelated `API_URL`. The override is limited to
  `VERCEL_ENV=preview`; Production and local deployments still require their
  explicit configured Worker URL.
- Tests added: six focused Worker URL tests cover normalization, retired-host
  replacement, missing Preview configuration, and non-Preview non-overrides.
- Deployment status: the URL fix is deployed in PR #96, but the live cart
  error remained until the Preview-only rate-limit fix was added. The rebuilt
  Preview storefront must still complete the same interactive cart journey
  before customer flow is credited as green.
- Rollback plan: revert the URL fallback and restore the Preview environment
  variable to the canonical Worker after confirming the deployment contract.
- Origin: interactive customer hard test against the protected Preview
  storefront.

### 22. Owner/admin operations are authenticated but not operationally configured

- Severity: High (admin operations unavailable; customer catalog remains
  independent)
- Evidence: authenticated `tradergofficial@gmail.com` owner/admin access loaded
  `/admin` and showed the dashboard. `/admin/users` rendered the Add User
  dialog but could not load users; `/admin/roles` reported that roles could not
  be loaded; `/admin/settings/integrations` reported integration health was
  unavailable; runtime settings later returned `Too many requests` after the
  bounded browser run. No mutation was submitted.
- Root cause boundary: the web admin bridge requires server-side
  `JWT_SECRET`, Supabase URL/publishable key, and tenant resolution from the
  staff membership ledger before it can issue the internal Worker token. This
  is a Preview deployment configuration blocker, not a safe reason to weaken
  tenant resolution or trust client-supplied organization IDs.
- Fix status: no unsafe code bypass was added. The required Preview Vercel
  environment configuration must be synchronized and then the owner checks
  rerun. The UI's generic errors remain a deployment signal, not evidence that
  the underlying records are empty.
- Mutation boundary: Add User was opened and cancelled without typing or
  submitting data. No user, role, catalog, integration, order, payment, or
  logistics mutation occurred.
- Origin: authenticated owner/admin interactive hard test.

### 23. Preview failed closed on Production-only rate-limit requirements

- The Preview storefront runs with `NODE_ENV=production`, but Preview is the
  isolated dev/sandbox deployment and is not required to carry Production's
  shared Upstash limiter.
- In the prior code, missing `UPSTASH_REDIS_REST_URL` or
  `UPSTASH_REDIS_REST_TOKEN` returned 429 for every public and admin route.
  That matched the interactive cart failure and the admin pages reporting
  `Too many requests`.
- Fix applied in this pass: Preview now uses the existing bounded in-process
  limiter for storefront and admin routes when Upstash is absent. Production
  remains fail-closed and still requires the shared limiter.
- This is intentionally a Preview-only availability fix; it is not a claim
  that an in-process limiter provides Production-grade cross-instance
  throttling.

## Newly discovered issues

### 20. Storefront availability ignored active checkout holds

- Severity: High (inventory consistency)
- Why it matters: the reservation boundary could reject a checkout after the Storefront still displayed the held quantity as available.
- Root cause: active `checkout_inventory_holds` were enforced by the reservation path but were not subtracted by POS inventory reads, cart reconciliation, checkout quote/order reads, or Storefront catalog responses.
- Files affected: `workers/backend/src/inventory.ts`, `workers/backend/src/cart-reconcile.ts`, `workers/backend/src/pancake-order.ts`, `workers/backend/src/pancake-catalog.ts`.
- Fix applied: all POS-backed read paths now subtract non-expired active holds and clamp effective quantity at zero, using the same organization/variation/status/expiry scope as reservation admission.
- Tests added or updated: inventory, cart, catalog, and checkout regression assertions verify the active-hold ledger is present in the SQL read paths; the focused suites and full commerce safety gate pass.
- Migration or env impact: none; this reads the existing `checkout_inventory_holds` table.
- Rollback plan: revert the read-path changes only as a coordinated change with an equivalent reservation-aware availability contract.
- Origin: hard Storefront-to-POS inventory consistency review.

### 15. Catalog event processing had a stale-write bypass

- Severity: High (POS-to-Storefront data integrity)
- Why it matters: a delayed or incomplete POS event could overwrite newer product metadata, sellability, or inventory in the Storefront projection.
- Root cause: `applyNormalizedProduct` accepted `force: true`, the event worker used it, and both product and variation upserts allowed a null incoming `source_updated_at` to replace a known timestamp.
- Files affected: `workers/backend/src/pancake-catalog.ts`, `workers/backend/src/pancake-catalog.test.ts`.
- Fix applied: removed the force option and event caller bypass; both projection upserts now accept an update only when the existing timestamp is null or the incoming timestamp is non-null and at least as new.
- Tests added or updated: the reconciliation contract asserts the exact product and variation freshness predicates and corrected parameter counts; a concurrent 1,000-event catalog storm now proves the newest product projection wins; the Worker catalog suite and full commerce safety gate pass.
- Manual/runtime verification: the live Preview POS read confirmed the expected 100/500 fixture set; the hosted Storefront currently fails closed with `pancake_catalog_stale` rather than serving unverified data.
- Migration or env impact: none.
- Rollback plan: revert the code and test changes together only if a reviewed alternative monotonic-write boundary is deployed first.
- Origin: newly discovered by strategy-red-team audit.

### 16. GitHub Actions had invalid immutable setup-node pins

- Severity: High (release availability)
- Why it matters: the Worker deployment workflow failed during GitHub job setup, before any repository safety gate or deployment guard could run.
- Root cause: several workflows used typoed `actions/setup-node` SHAs (`49933da...` or suffixes ending in `0020`/`0024`) that GitHub could not resolve.
- Files affected: multiple workflows under `.github/workflows/`, including the Worker deploy, Preview fixture, lifecycle, parity, security, and governance lanes.
- Fix applied: all `actions/setup-node` references now use the verified v4.4.0 SHA `49933ea5288caeca8642d1e84afbd3f7d6820026`; the new `check:github-action-pins` contract scans every workflow.
- Tests added or updated: `scripts/check-github-action-pins.mjs`, its two-case regression test, and the mandatory `test:stress-safety` gate.
- Manual/runtime verification: GitHub run `50863108224` was inspected and showed the exact action-resolution failure; the local pin contract now passes across 18 workflow files.
- Migration or env impact: none.
- Rollback plan: restore only a verified immutable SHA if a future action update is required; never substitute a guessed hash.
- Origin: release/CI audit.

### 17. POS delete events retried forever instead of retiring Storefront data

- Severity: High (POS-to-Storefront lifecycle integrity)
- Why it matters: deleting a product in POS could leave the product published in the Storefront until a later full reconciliation, while the event worker repeatedly attempted to fetch an object that no longer existed.
- Root cause: `processPancakeCatalogEvent` treated every event as a refetch, including `product.deleted`, and the queued job discarded the event type.
- Files affected: `workers/backend/src/pancake-catalog.ts`, `workers/backend/src/pancake-catalog.test.ts`.
- Fix applied: deletion jobs now atomically mark the product and all variations unavailable, acknowledge the inbox event, and apply the same monotonic timestamp guard used by upserts so a delayed delete cannot hide a newer update.
- Tests added or updated: regression coverage proves a delete does not call the POS API and retires both projection tables; the 1,000-event freshness stress test remains green.
- Migration or env impact: none.
- Rollback plan: revert the event-handler and regression test together only after an equivalent deletion boundary is deployed.
- Origin: hard lifecycle review of the requested POS add/edit/delete smoke path.

### 18. Worker readiness could contradict the Storefront catalog contract

- Severity: High (deployment verification)
- Why it matters: `/readyz` could report `catalog.ready=true` after any historical successful reconciliation while the public catalog route correctly rejected the same binding as stale.
- Root cause: readiness checked `reconcile_status='completed'` and a positive fetched count but did not apply `pancakeCatalogHealthError` or the configured freshness window.
- Files affected: `workers/backend/src/router.ts`, `workers/backend/src/index.test.ts`.
- Fix applied: readiness now uses the same freshness predicate as the Storefront catalog route, so stale bindings return `catalog.ready=false` and HTTP 503.
- Tests added or updated: readiness regression coverage now proves stale bindings are not ready; Worker typecheck and the catalog/index suites pass.
- Migration or env impact: none; `PANCAKE_CATALOG_MAX_STALENESS_SECONDS` remains an explicit runtime option with the existing default.
- Rollback plan: revert the readiness helper and regression test together only if the public catalog route and readiness route are deliberately given a different reviewed contract.
- Origin: live Preview contradiction found during deployment-boundary red-team review.

### 19. Catalog reconciliation timed out on bounded Preview pages

- Severity: High (availability under inventory synchronization)
- Why it matters: a 100-row POS page previously performed one product upsert
  and one variation upsert per row inside a single transaction. Under the
  persistent 100-product × 5-variation Preview fixture, reconciliation could
  remain `running` at an intermediate cursor and leave the Storefront serving
  `pancake_catalog_stale` even though POS was healthy.
- Root cause: sequential database round trips scaled with every variation in a
  fetched page.
- Files affected: `workers/backend/src/pancake-catalog.ts`,
  `workers/backend/src/pancake-catalog.test.ts`.
- Fix applied: reconciliation now uses one parameterized batch upsert per
  projection table per POS page while retaining the monotonic source timestamp
  predicates and the existing transaction boundary.
- Tests added or updated: a 100-row hard-stress regression asserts exactly one
  product batch and one variation batch; the local Preview projection smoke
  now reconciles 100 products and 500 variations successfully.
- Manual/runtime verification: hosted Preview `/readyz` and catalog both return
  HTTP 200; hosted catalog parity is 100 products, 500 variations, quantity 7.
- Migration or env impact: none.
- Rollback plan: revert the batch helper and regression test together only
  after a reviewed bounded write strategy is available.
- Origin: runtime diagnosis after the Preview lifecycle smoke hung at cursor 3.

### 13. Preview POS mutation was not sufficient proof of Storefront readiness

- Severity: Critical (end-to-end verification)
- Why it matters: a POS create/edit/inventory/delete run can pass while the Storefront still serves a stale catalog projection. Treating provider mutation as a green smoke test creates false confidence and can hide queue, cron, database, or tenant-binding failures.
- Root cause: the first Preview lifecycle runner mutated Pancake and queried the hosted Worker immediately, but did not invoke the protected Preview catalog reconciliation job. The Preview Worker consequently returned only the existing release fixture after the POS run.
- Files affected: `scripts/pancake-preview-lifecycle-smoke.mjs`, `.github/workflows/pancake-preview-lifecycle-smoke.yml`, `scripts/check-preview-lifecycle-workflow.mjs`, `scripts/pancake-preview-local-projection-smoke.ts`, `package.json`.
- Fix applied: the bounded runner now requires `UVS_STRESS_CRON_SECRET`, invokes `/internal/cron/pancake-catalog-reconcile`, polls the Storefront projection, and fails with observed product/variation counts when parity is not reached. The workflow defaults to 100 products × 5 variations, performs one real delete, and hides/verifies the remaining generated fixtures. A separate local projection lane directly runs reconciliation against the Preview database without touching Production.
- Tests added or updated: workflow safety checker; lifecycle syntax and diff checks; local projection cleanup assertion; full typecheck; 30 Worker route/telemetry tests; commerce safety suite.
- Manual/runtime verification: Preview POS completed the persistent 100-product/500-variation fixture lifecycle, and the hosted Preview projection now returns the same 100 products and 500 variations after bounded reconciliation. No Production mutation was performed.
- Current persistent fixture verification: the guarded local Preview run created/retained 100 `UVS-SMOKE-FIXTURE-*` products and 500 variations at quantity 7, passed edit and temporary create/delete checks, reconciled the local Storefront projection to 100 products and 500 variations, and the hosted Preview catalog independently matched 100 products, 500 variations, and quantity 7.
- Migration or env impact: add the GitHub Preview environment secret `STOREFRONT_PREVIEW_CRON_SECRET` and the existing `PANCAKE_PREVIEW_WAREHOUSE_ID` variable. No schema migration.
- Rollback plan: disable the manual workflow; code rollback is reversible, but do not remove the reconciliation secret until no Preview lifecycle run depends on it.
- Origin: user-reported requirement and red-team/runtime audit.

### 14. External sandbox order testing remains permit-gated

- Severity: High (payment/logistics safety)
- Why it matters: payment and logistics writes can create real financial, fulfillment, or courier side effects. A local or Preview flag alone is not enough authority to exercise those providers.
- Root cause: the repository has deterministic local hard-stress tests and a one-order sandbox permit contract, but no currently visible repository secret proves that a disposable HitPay/Pancake logistics sandbox is configured for a real order lifecycle.
- Files affected: `workers/backend/src/external-mutation-safety.ts`, `workers/backend/src/commerce-hard-stress.test.ts`, `workers/backend/src/external-mutation-safety.test.ts`, `scripts/stress-test/tools/stress-profile.cjs`.
- Fix applied: preserved fail-closed provider guards; local simulated runs prove Storefront/payment/logistics isolation without transport calls. The guarded canary now requires an idempotent retry to return the same provider order and checkout URL, and rejects a changed payload under that key with `409 idempotency_key_reused`. Real sandbox mutation remains blocked unless the exact tenant/shop, held-or-sandbox logistics mode, unexpired one-order permit, and provider sandbox endpoints are present.
- POS failure handling: if saga creation or the external order create fails before a POS order exists, checkout holds are released immediately; an external-create timeout also records the saga as `failed` before the public `pancake_order_unavailable` error is returned. This prevents both accepted-but-invisible orders and temporary inventory starvation.
- Production cron boundary: the scheduled/manual Storefront operations workflow now refuses every ref except `main`, in addition to pinning the canonical Production Worker and protected cron secret. This prevents a manually dispatched `dev` or arbitrary branch workflow from invoking Production mutation endpoints.
- Tests added or updated: existing 1,000-concurrency commerce stress tests, changed-payload retry rejection, provider transport refusal tests, and the canary retry contract remain in the commerce safety gate.
- Manual/runtime verification: local simulated commerce safety passes; no live payment or fulfillment mutation was attempted.
- Migration or env impact: none; real sandbox execution requires operator-managed, environment-scoped secrets and permit values.
- Rollback plan: revoke the permit or remove the sandbox secret; no code rollback is required.
- Origin: strategy-red-team and engineer audit.

### 0. Stable domain now serves UVS

- Severity: Resolved in the latest external smoke check
- Evidence: on 2026-12-20, `https://uvmusicstore.shop/` returned a Vercel 308 redirect to `https://www.uvmusicstore.shop/`; the canonical `www` host returned HTTP 200 with the Universal Music Store title. `https://www.uvmusicstore.shop/api/health` and `/api/health/sop` both returned HTTP 200, with the latter reporting the Cloudflare Worker commerce origin as configured and reachable.
- Impact: the public stable domain is now routed to the UVS storefront. Keep the redirect and canonical-host checks in deployment smoke coverage so a registrar or Vercel-domain regression is detected.
- Boundary: external DNS/Vercel routing. This is read-only evidence; no DNS or production resource was changed by the check.

### 0. Preview and Production are independently onboarded

- Severity: P1 (environment onboarding)
- Evidence: Preview and Production `/readyz` return 200 with `databaseRoles.app=true` and `databaseRoles.app-read=true`; Preview is bound to Pancake shop `1943092442` and Production to `430189493` under separate organization IDs (`uvs-preview` and `uvs-production`) and reconcile catalog projections independently.
- Impact: catalog reads are now proven against each isolated database; content publishing and checkout/webhook verification remain separate environment operations.
- Fix in repo: preview deployment configuration now uses `uvs-preview` instead of the local QA tenant, and preview onboarding is repeatable through the catalog binding/reconciliation path.

### 0. Queue consumers already exist outside the current Worker name

- Severity: P1 (deployment hygiene)
- Evidence: the dev and production commerce queues already have active consumers targeting `uvs-backend-*`; Wrangler configuration and the preview deployment now use those existing Worker names, avoiding duplicate consumers.
- Impact: the dead-letter queues intentionally have no consumers; they are failure sinks for the primary queue consumers and must not be treated as orphaned resources.
- Current verification: `uvs-commerce-dev` has consumer `uvs-backend-preview` with `uvs-commerce-dev-dlq` as its dead-letter queue; `uvs-commerce-production` has consumer `uvs-backend-production` with `uvs-commerce-production-dlq` as its dead-letter queue. Both primary queues have their configured producers and both Hyperdrive configs are referenced by the matching Worker environment.
- Boundary: Cloudflare resource ownership. No inactive UVS queue or Hyperdrive resource was identified, so no resource was deleted.

### 1. Maintenance route prefix matched unrelated paths

- Severity: Medium
- Why it matters: `/maintenance-old` could be treated as an operational maintenance route instead of a normal missing page. Broad prefix matching creates protocol drift and unexpected redirects.
- Root cause: `startsWith("/maintenance")` was used as the route boundary.
- Files: `apps/web/src/middleware-policies/storefront.ts`
- Fix: Added `isMaintenancePath()` with exact `/maintenance` and `/maintenance/*` segment matching.
- Tests: `apps/web/src/middleware-policies/storefront.test.ts`
- Runtime verification: `/maintenance` returns 307 when disabled; `/maintenance-old` and `/maintenance-room` return 404.
- Migration/env impact: None.
- Rollback: Revert the helper and its call sites.
- Origin: Audit-derived.

### 2. Route inventory documented retired public routes

- Severity: Low
- Why it matters: `ARCHITECTURE.md` still listed `/track` and `/errors/[code]` even though those surfaces were retired. Stale documentation causes operators and future code changes to reintroduce dead paths.
- Root cause: Documentation and generated application inventory were not refreshed after route deletion.
- Files: `ARCHITECTURE.md`, `apps/web/public/application-map.json`
- Fix: Documented authenticated account order tracking as the canonical path and regenerated the application map.
- Tests: Full suite includes route and security contracts.
- Runtime verification: `/track`, `/track/abc`, and `/errors/404` return 404.
- Migration/env impact: None.
- Rollback: Restore the documentation only if those routes are intentionally reintroduced with real implementations.
- Origin: Audit-derived.

### 3. Local auth bypass flags diverged across route boundaries

- Severity: Medium (development/test parity; production-safe by construction)
- Why it matters: session resolution accepted four documented local bypass names, while admin middleware and page guards only recognized `AUTH_DISABLED`. A local run using `AUTH_DISABLE` or a public alias could authenticate the session but still be redirected by an admin route guard.
- Root cause: auth flag parsing was duplicated in middleware, page guards, and session resolution.
- Files: `apps/web/src/lib/auth-policy.ts`, `apps/web/src/lib/auth.ts`, `apps/web/src/middleware-policies/admin.ts`, `apps/web/src/lib/require-page-permission.ts`, dashboard layout/page.
- Fix: centralized the development-only flag policy and made production reject every bypass alias.
- Tests: `apps/web/src/lib/auth-policy.test.ts` plus the existing auth suite.
- Runtime verification: route smoke remained stable (`/admin` 307 without a session; storefront and account routes unchanged under local auth mode).
- Migration/env impact: none; this only makes the already-documented local aliases consistent.
- Origin: Audit-derived.

### 4. Production-build cleanup helper had a stale variable reference

- Severity: Medium
- Why it matters: the documented isolated-build escape hatch (`SKIP_NEXT_CLEAN=1`) crashed before the build, preventing safe validation while a development server was running.
- Root cause: the cleanup helper was migrated from one output directory to three but retained the removed `nextOutputDir` interpolation in two diagnostic paths.
- Files: `scripts/clean-next-dir.cjs`, `scripts/clean-next-dir.test.cjs`
- Fix: diagnostics now report the complete generated-directory list without referencing deleted state.
- Tests: skip-mode regression test plus a successful isolated production build.
- Origin: Audit-derived.

### 5. Browser auth state could drift from the server session

- Severity: High (route consistency)
- Why it matters: the client session provider could locally declare authentication disabled while the server still required a session, producing inconsistent onboarding and protected-page behavior.
- Root cause: the browser provider maintained a separate public bypass check instead of consuming the server session endpoint.
- Files: `apps/web/src/lib/auth-client.tsx`, `apps/web/src/lib/auth-policy.ts`, `apps/web/src/middleware-policies/storefront.ts`
- Fix: removed the client shortcut and kept local bypass policy server-owned, with the explicit local E2E exception preserved.
- Tests: full web suite and route matrix.
- Origin: Roast/QA audit-derived.

### 6. Post-auth callback paths accepted unsafe protocol-relative URLs

- Severity: High (navigation safety)
- Why it matters: values such as `//external-host` must never become a redirect destination after login or OAuth completion.
- Root cause: several callback guards checked only for a leading slash.
- Files: `apps/web/src/lib/safe-internal-path.ts`, login/E2E/onboarding pages, auth actions, OAuth callback route.
- Fix: centralized same-origin internal-path validation and applied it to every post-auth navigation boundary.
- Tests: `apps/web/src/lib/safe-internal-path.test.ts` plus the full auth suite and built-runtime smoke.
- Origin: Roast/QA audit-derived.

### 7. Invalid dynamic catalog routes could hold requests open

- Severity: Medium (availability)
- Why it matters: invalid `/shop/*` and `/collections/*` requests could wait indefinitely on a Worker-backed catalog call instead of resolving to a controlled not-found/service state.
- Root cause: shared catalog fetches had no request deadline.
- Files: `apps/web/src/lib/catalog-worker-fetch.ts`
- Fix: added one eight-second deadline at the shared catalog boundary so all dependent routes inherit bounded behavior.
- Tests: complete 58-page route matrix, including materialized dynamic routes; full web suite.
- Origin: QA route-matrix audit-derived.

### 8. Worker migration status could fail open

- Severity: High (release verification)
- Why it matters: an unapplied Worker ledger was reported as JSON but the status command still exited successfully, allowing a deployment check to treat missing tables as healthy.
- Root cause: `scripts/run-worker-migrations.mjs` printed status without converting an invalid or unapplied record into a failing process status.
- Files: `scripts/run-worker-migrations.mjs`.
- Fix: status now returns a non-zero exit status whenever the migration record or required schema is incomplete; the same runner accepts explicit `UVS_ENV_FILE` targeting for Preview and Production.
- Tests: `scripts/worker-migration-contract.test.mjs`; Preview and Production status checks both pass after migration.
- Runtime verification: 149 platform migrations are applied in each database; Worker ledger schema is valid in both.
- Migration/env impact: additive Worker ledger migration applied to both separated Supabase projects; future target selection is explicit.
- Rollback: revert the runner change only; do not remove the already-applied ledger tables without a reviewed destructive migration.
- Origin: Audit-derived.

### 9. The shared environment example silently overwrote Preview credentials

- Severity: High (environment isolation)
- Why it matters: duplicate dotenv keys make the last Supabase block win, so a developer can believe Preview is configured while the process actually uses Production values.
- Root cause: `.env.example` repeated the same runtime names under separate Preview and Production headings.
- Files: `.env.example`, `docs/operations/preview-production-runbook.md`, `docs/secrets-sync.md`, `scripts/check-env-example-contract.mjs`.
- Fix: the single example now uses explicit `PREVIEW_*` and `PRODUCTION_*` credential names and documents copying each block into its target runtime file. The contract rejects duplicate or unscoped Supabase keys.
- Tests: `scripts/check-env-example-contract.test.mjs` and `pnpm quality:contracts`; credentialed project separation is verified with `pnpm quality:contracts:local`.
- Runtime verification: `.env.local` and `.env.production` remain separately scoped with the application’s canonical runtime names; Supabase separation check passes.
- Migration/env impact: no runtime secret names changed; only the non-deployable example template and its guard changed.
- Rollback: restore the prior example only if the repository also restores a separate, validated environment-template strategy.
- Origin: User-reported and audit-derived.

### 10. Production Worker allowed Preview browser origins

- Severity: High (environment isolation)
- Why it matters: Production CORS policy should not authorize browser requests from the isolated Preview storefront; doing so creates an unnecessary cross-environment mutation surface.
- Root cause: `wrangler.jsonc` listed both stable and Preview storefront origins in the Production `ALLOWED_ORIGINS` value, while the preflight only checked for the stable origin.
- Files: `wrangler.jsonc`, `scripts/cloudflare-worker-config-preflight.mjs`, `scripts/cloudflare-worker-config-preflight.test.mjs`.
- Fix: Production now allows only `https://uvmusicstore.shop`; the config preflight rejects any Preview origin in the Production list.
- Tests: Worker config preflight suite and `pnpm quality:contracts`.
- Runtime verification: Preview continues to allow only its own site plus local development origins; Production and Preview use distinct organization IDs and Hyperdrive bindings.
- Migration/env impact: Worker deployment configuration only; no database changes.
- Rollback: restore the Production origin only if a documented cross-environment browser flow is introduced and separately authenticated.
- Origin: Audit-derived.

### 11. OAuth callback trust was shared across environments

- Severity: High (session boundary)
- Why it matters: accepting a callback origin from the other environment can send an authenticated flow across Preview and Production, undermining the separated deployment contract.
- Root cause: the callback helper hard-coded both public hosts as trusted regardless of the deployment's configured `NEXT_PUBLIC_SITE_URL`.
- Files: `apps/web/src/lib/auth-callback-origin.ts`, `apps/web/src/lib/auth-callback-origin.test.ts`.
- Fix: when a deployment has a configured public site URL, callback validation accepts that origin only; local loopback and Vercel deployment hosts remain supported.
- Tests: callback-origin tests now cover both positive environment matches and cross-environment rejection; full web tests remain green.
- Runtime verification: Preview and Production environment files specify different public site URLs, and Worker CORS now follows the same isolation rule.
- Migration/env impact: no new variables; uses the existing `NEXT_PUBLIC_SITE_URL` contract.
- Rollback: revert the helper only if an explicitly documented cross-environment OAuth flow is introduced with separate session and tenant controls.
- Origin: Audit-derived.

### 12. Local development could inherit a stale Worker or database endpoint

- Severity: High (local environment correctness)
- Why it matters: a developer could start the unified local stack while an old shell export still pointed `API_URL`, `APP_DB_URL`, or Supabase credentials at another environment. The server would start successfully but render an empty/fallback storefront or mutate the wrong tenant.
- Root cause: local dotenv loading used `override: false`, so inherited process values silently outranked `.env.local`.
- Files: `scripts/dev-worker-first.mjs`, `scripts/load-monorepo-root-env.cjs`, `scripts/load-monorepo-root-env.test.cjs`, `scripts/check-local-worker-tenant-contract.mjs`.
- Fix: development startup now treats `.env.local` as the local source of truth and preserves only process-owned `NODE_ENV`; production builds continue to preserve injected deployment values.
- Tests: local environment precedence tests, local Worker tenant contract, and the full contract suite.
- Runtime verification: the existing process was observed calling the stale `ums-backend-preview` Worker, while the configured local Worker returned catalog data; after restarting the bounded stack, the homepage loaded the Preview catalog and the browser reported no console errors.
- Migration/env impact: no secret names changed; only local startup precedence changed.
- Rollback: revert the launcher/config-loader change if a documented local override mechanism is added instead.
- Origin: Runtime browser audit.

## Fixed in this pass

- Added a Preview-only POS lifecycle smoke runner with bounded 100 × 5 catalog mutation, edit, inventory, delete, hide-cleanup, reconciliation, and Storefront parity verification.
- Added a direct local Preview projection smoke lane for deterministic database-backed reconciliation checks.
- Made the Preview lifecycle contract part of `test:stress-safety`.
- Wired courier telemetry into the Worker route table and APP database gate, including tenant mismatch and concurrent idempotency coverage.

- Tightened maintenance route matching.
- Preserved disabled maintenance behavior as a 307 redirect to `/` with `Cache-Control: no-store`.
- Preserved enabled maintenance behavior as a 503 response with `Retry-After: 300`.
- Kept the maintenance page defense-in-depth `notFound()` guard.
- Removed the old generic `/errors/[code]` and `/errors/error` surfaces rather than leaving fake status pages that could render with successful responses.
- Refreshed route documentation and generated application inventory.
- Regenerated the route-state manifest from the current 58-page tree and removed stale generic error-route inventory.
- Unified local auth-bypass semantics across server session, middleware, and admin page guards.
- Removed the unused HTTP error taxonomy exports; Knip is now clean.
- Fixed the isolated production-build cleanup path and verified the production build generated all current routes successfully.
- Regenerated the checked-in Admin OpenAPI YAML/PDF from the current route tree (128 generated operations); source-drift verification reports 278 matching operation hashes.
- Removed the client-side auth bypass shortcut, hardened every post-auth callback path against external/protocol-relative redirects, and bounded shared catalog requests.
- Closed the CMS-to-Storefront mutation seam: local admin saves now invalidate the same page, redirect, experiment, media, metadata, navigation, announcement, and sitemap surfaces as signed CMS publish events.
- Closed the POS-to-Storefront cache seam: catalog, category, facet, and collection reads no longer hide Pancake projection changes behind a stale ISR snapshot; commerce invalidation also clears the category/facet tags.
- Regenerated the Admin OpenAPI reference after route changes and corrected a sitemap assertion that still used the retired Vercel hostname.
- Corrected the CMS environment contract so the required production `CMS_ADMIN_JWT_SECRET` is accepted while preview-only credentials remain blocked.
- Removed the false requirement for a production read-replica Hyperdrive and removed the unused read-replica URL environment variable.
- Made Worker migration targeting explicit with `UVS_ENV_FILE`; applied and verified the Worker ledger migration in both `.env.local` (Preview) and `.env.production` (Production).
- Added forward-only Supabase privilege migrations for both server (`service_role`)
  and browser (`anon`/`authenticated`) roles. RLS remains enabled on every
  public application table; direct REST checks now succeed in both Preview and
  Production instead of failing on missing table grants.
- Corrected the production local environment's malformed Supabase secret value,
  retired replica placeholder, and stale `uvs-backend-production` Worker origin.
- Removed the unsafe local tenant fallback from `.env.production`; production
  environment validation now rejects local/test/placeholder organization IDs,
  while the explicit local separation check still verifies the two Supabase
  projects independently.
- Kept the internal API constant-time comparison helper private to its Worker
  boundary; the release gate now reports no unused exports.
- Consolidated cart recovery onto `CART_BIND_SECRET` and removed the retired HMAC secret name from source and local environment files.
- Corrected Tailwind `calc()` spacing in the CMS builder so responsive canvas sizing is valid CSS.
- Removed the live Pancake image refresh from the homepage critical path. The homepage now renders from the published Worker catalog projection, so a slow POS provider cannot make a healthy catalog appear unavailable.
- Made credentialed Supabase integration tests explicit opt-in; the default suite no longer mutates or depends on a privileged external database.
- Pinned the local Cloudflare Worker launcher to the isolated `uvs-preview`
  tenant and Preview database. Wrangler now receives explicit CLI overrides so
  the web app's `.env.local` CMS tenant cannot leak into Worker catalog reads.
- Removed the unused web `alert`/`input-group` wrappers, their orphaned
  `class-variance-authority` dependency, and dead analytics/SEO exports; Knip
  now reports no unused files, dependencies, or exports.
- Removed the retired account-return URL from the deployed private-page
  contract. The latest canonical-host smoke confirms the stable domain serves
  the UVS application; private-page authorization remains a separate session
  test, not a DNS failure.
- Made Worker migration status fail closed and applied the Worker ledger to both
  separated Supabase projects with explicit Preview/Production targeting.
- Removed duplicate Supabase runtime keys from `.env.example`; Preview and
  Production credential blocks are now uniquely named and contract-checked.
- Made `.env.local` authoritative for local startup so stale inherited Worker,
  database, and Supabase endpoints cannot silently cross environment boundaries.
- Repaired the local simulated checkout-to-order proof: auth-disabled local E2E
  now uses an explicit Worker-only identity marker, and the lifecycle test
  asserts the shopper-facing `UMS-...` order reference instead of the internal
  stress ID. The marker is rejected outside the local simulation profile.
- Closed the direct Worker checkout bypass: non-simulated order creation now
  requires the server-only `INTERNAL_API_KEY`, and the Next checkout proxy
  forwards that key only after validating the customer session. Missing or
  invalid proxy credentials are rejected before database or Pancake work.

## Current corrected-audit reconciliation

The ten findings from the corrected audit are tracked in
`docs/production-hardening-findings-matrix.md`. Findings A, C, D, F, and I
are closed in the active Worker/web topology and have focused tests. B and G
are obsolete claims from the removed topology, not missing live behavior. E,
H, and J are intentional deployment-boundary contracts: Worker/GitHub
scheduling, Cloudflare error surfaces, and Upstash-backed rate
limiting respectively. Their production credentials and bindings still need
deployment smoke verification.

The historical 403-row evidence ledger under `artifacts/verification` is not
current release proof. Its verifier correctly reports stale hashes, expired
timestamps, and several artifacts from removed historical paths. Those records
were not rewritten or timestamped without rerunning the underlying checks.
The current release evidence is the focused tests, route contracts, live route
smoke, full web suite, and production build listed below.

## Remaining external verification

- Preview and Production Worker readiness and binding checks have live evidence, but hosted catalog projection is not currently proven: Preview returns `pancake_catalog_stale`, while Production exposes a legacy readiness contract.
- A real authenticated customer session, non-production Pancake order, webhook delivery, and fulfillment progression still require an explicitly authorized sandbox/provider run.
- `pnpm check:external-integrations` is the read-only deployment smoke check for Resend and Upstash. The latest explicit local check (`UVS_ENV_FILE=.env.production pnpm check:external-integrations`) rejects the configured Resend credential with HTTP 401; no email was sent and no Redis key was written. Correct or rotate the Resend credential, then rerun the check. This local env-file result does not by itself prove the GitHub deployment environment has the same values.
- Resend delivery and CDN behavior still require deployment-level smoke tests. Vercel proxy, TLS, redirect, canonical-host, and public-domain API routing passed the latest read-only smoke check above.
- Production Worker deployment is complete with organization `uvs-production` and Pancake shop `430189493`. A separate read-replica Hyperdrive is not required: the Worker uses the primary Hyperdrive for both roles until a replica is deliberately provisioned.

## Duplicates consolidated

- The shared `HttpErrorPage` remains the canonical error UI. Retired generic status pages were deleted.
- Route policy selection remains centralized in `apps/web/src/proxy.ts`; storefront and admin policy modules own their respective boundaries.
- Authenticated order tracking remains under `/account/orders/[orderId]`; no public tracking UI is retained.

## Logic corrected

- Maintenance availability is now a route contract, not only a component condition.
- Disabled maintenance is inaccessible as a page and returns the shopper to the storefront.
- Active maintenance is a real temporary-unavailable response.
- Legacy status routes fail as 404 instead of presenting status copy without a matching protocol response.
- Account onboarding remains scoped to `/account`; explicit guest checkout remains exempt.

## Test coverage added

- Added maintenance route-boundary unit coverage.
- Full web suite: 401 tests passed.
- Worker backend suite: 282 tests passed.
- Focused compliance, campaign, experiment, cron, rate-limit, and platform-data contract suites passed.
- Live Worker `/store/experiments` route returned 200 with a tenant-scoped empty result in the local runtime.
- Database migration parity: 149 platform migrations are applied with no
  pending files in both databases; Worker ledger migration is applied and
  schema-verified in both.
- Environment template contract: Preview/Production Supabase blocks are
  explicit and unique; duplicate-key regression tests pass.
- Knip unused-code audit: passed with no findings.
- TypeScript: passed.
- Web ESLint: passed.
- Route-state contract: 58 page routes inventoried, all with loading and error boundaries.
- Route-ownership contract: 93 route files have explicit ownership with no unsafe Worker-origin database imports.
- Production build: passed with the live dev server preserved via isolated output (`NODE_ENV=production SKIP_NEXT_CLEAN=1`).
- `git diff --check` for the changed hardening surface: passed.
- Live route smoke checks: passed for public, checkout, account, admin, health, maintenance, legacy tracking, legacy error, and unknown routes.
- Public Vercel deployment smoke: `/api/health` returned 200, the cron route returned 401 without its secret, and retired `/track`, `/errors/404`, and `/maintenance-old` paths returned 404; the Vercel homepage rendered the UVS catalog. The apex redirects to `www`, whose storefront, `/api/health`, and `/api/health/sop` returned successfully in the latest read-only check.
- Complete page-route matrix: 58/58 routes returned without a 5xx or timeout; 42 returned normally and 16 correctly redirected to login.
- Blocking release gate: `pnpm release-gate` passed after the internal API helper export cleanup; lint, Knip, contracts, build, security, route guards, migrations, and the full test suite are green.
- Built-runtime smoke: callback sanitization, protected-route redirects, maintenance gating, retired routes, health, and unknown-route behavior verified.
- Admin OpenAPI contract: 80 route operations, 148 executable schemas, 2 heuristic schemas, 0 unresolved schemas, and 278 source hashes matched.
- CMS/POS boundary regression suite: 401 web tests passed, 56 platform-data tests passed, and the credentialed payment-ledger integration passed against both the isolated Preview and Production Supabase projects with temporary rows cleaned up after each run. Pancake catalog/order/webhook tests passed with no failures.
- Direct unauthenticated order requests to both deployed Worker environments
  return `401` before database/provider work; authenticated proxy-key behavior
  is covered by the Worker order tests.
- Dual-database ownership verification: the CI-safe quality-contract gate runs the Cloudflare Worker environment/binding preflight, while `pnpm quality:contracts:local` adds the credentialed Supabase project-separation check. The disposable integration test proves the canonical write/update/read/delete path against each environment's own credentials.
- Local Worker isolation: a fresh Wrangler boot returned `/healthz` 200 with
  database access and `/store/pancake/catalog?limit=100` 200 with 10 Preview
  products; the tenant contract check prevents regression.
- Local simulated commerce lifecycle: auth, profile readiness, catalog checkout,
  order detail, payment-pending state, Worker cancellation, and cancelled state
  passed end to end in 26 seconds.
- Client async-state hardening: checkout profile loading now aborts on session/
  component changes, and address barangay reconciliation reads the latest
  address/callback refs instead of stale effect closures. Web lint, typecheck,
  focused address tests, and React Doctor pass with 0 errors and 95 advisory
  warnings within the configured budget.
- Public rate-limit hardening: production no longer falls back to an
  instance-local limiter when Upstash is missing or unavailable; it fails
  closed. Local development and explicitly local E2E retain the bounded local
  fallback, with regression coverage for both production failure paths.

## Breaking change review

- Direct requests to `/maintenance` while maintenance mode is disabled now redirect to `/` instead of rendering a not-found page. This is intentional operational behavior.
- `/track`, `/track/[orderId]`, and `/errors/[code]` remain unavailable. Consumers must use `/account/orders/[orderId]` for authenticated order status.
- The current databases are migrated: 149 platform migrations are applied in both environments, and the Worker ledger migration is schema-verified in both. Future Worker migration runs must select the target explicitly with `UVS_ENV_FILE=.env.local` or `UVS_ENV_FILE=.env.production`.

## Remaining risks

- Repository package lint passes; static public SVG assets are not part of the ESLint input set.
- The repository contains substantial unrelated dirty/deleted files. They were not reverted.
- Preview edge deployment has a healthy legacy `/readyz` response, but the current catalog route returns `pancake_catalog_stale`; it is not current Storefront projection proof until the reviewed Worker is redeployed and reconciliation succeeds.
- Historical production Worker/catalog smoke passed at the time it was recorded: health, readiness, database access, catalog products, public metadata, and home returned successfully. The current deployed-health contract now supersedes that result and currently reports incomplete production Worker configuration until the reviewed deployment is promoted.
- The last recorded Cloudflare production Worker inventory was incomplete (`AUTH_SECRET`, `CMS_ADMIN_JWT_SECRET`, `CRON_SECRET`, `HITPAY_API_KEY`, `HITPAY_SALT`, and `SUPABASE_SECRET_KEY` were absent at that audit point). The deployment workflow now requires the complete runtime secret set, synchronizes it from the selected GitHub environment through Wrangler, and blocks before migration/deploy when any required value or remote secret name is missing; rerun the inventory step after secrets are updated.
- The latest local production-env external check fails Resend authentication (HTTP 401). The deployment workflow now runs this read-only check before database migration and blocks until the deployment environment's Resend and Upstash configuration is healthy.
- The public storefront currently reports Vercel deployment commit `b082dae9d0d231fed83ecc1c0b5539027e02cc9f`, an older ancestor of this hardened branch. Its production Worker `/readyz` response also omits the required runtime-configuration contract. The deployed-health and production Worker workflows now compare the storefront commit to the reviewed GitHub SHA and fail closed on drift; production must be redeployed from the reviewed `main` commit before release evidence can be considered current.
- Production external-service order creation and fulfillment progression remain unverified because those operations require a real customer checkout and provider webhook delivery; the production tenant and catalog binding are now present.
- Public domain routing is currently verified by the latest canonical-host and storefront/API smoke checks; repeat it after any DNS or Vercel domain change.
- POS edge-cache freshness remains deployment-dependent for any external CDN that ignores the Worker `no-store` response; the application boundary itself now requests live data and has explicit invalidation coverage.
- The application map is generated output and must be regenerated whenever route files change.

## Final ship verdict

Not ready for production release.

### 2026-12-22 deployed boundary evidence

- Preview Worker `/readyz` returned HTTP 200 with `status=ok`, app database ready, catalog ready, current configuration contract, and zero missing configuration values.
- Production Worker `/readyz` returned HTTP 200 with `status=ok` and app database ready, but omitted the current configuration/catalog readiness contract and deployment commit. This is a legacy deployment, not evidence that Production is release-ready.
- `.github/workflows/worker-deploy.yml` and `.github/workflows/deployed-health-contract.yml` fail closed on this legacy shape; Production must be redeployed from `main` through the protected deployment environment before the boundary is considered verified.

The local route and regression evidence is strong, and the public domain routing is healthy. Release remains blocked until the production deployment provenance is current, the required production Worker secrets and `/readyz` configuration are verified, Resend credential health is restored, and controlled checkout/webhook/account-order verification is complete. Public DNS/TLS routing is no longer the active blocker. The deployment workflow fails closed on missing Worker secrets, incomplete `/readyz` configuration, external integration health, and storefront commit drift.

## Proposed commit groups

- `fix(routes): enforce maintenance route boundary and protocol behavior`
- `refactor(errors): remove retired generic status pages`
- `test(routes): cover maintenance and legacy route contracts`
- `docs(architecture): remove retired public tracking and refresh application map`

## 2026-12-21 commerce boundary follow-up

### Fixed in this pass

- Added `scripts/pancake-preview-lifecycle-smoke.mjs`, a preview-only POS lifecycle runner that creates bounded disposable products, edits them, updates inventory, verifies both POS and Storefront projections, and hides every fixture in a `finally` cleanup path.
- Added `.github/workflows/pancake-preview-lifecycle-smoke.yml`, manual-only and pinned to the `dev` branch, preview GitHub environment, exact Preview tenant/shop, disabled order creation, and canonical Preview Worker.
- Added `scripts/check-preview-lifecycle-workflow.mjs` to prevent production references, scheduled external mutations, missing opt-in, or missing cleanup from entering the workflow.
- Pancake `is_hidden` and `is_locked` flags now determine catalog sellability when explicit `sellable` fields are absent.
- Direct Production logistics mutation now fails closed because Pancake POS is the approved logistics bridge and no direct courier adapter is reviewed.
- Courier telemetry ingress is capped at 16 KiB before HMAC/database work, and its tenant/courier/shipment tests are part of the mandatory commerce safety suite.
- Courier telemetry is now wired to the Worker at `/api/integrations/couriers/telemetry`, behind the APP database gate; unsigned, Worker-configured-tenant-mismatched, wrong-courier, inactive-shipment, oversized, and duplicate requests fail closed.
- Delivery migration contracts now explicitly verify the bounded shipment transition matrix, tenant-scoped event lookup, monotonic late-event handling, event idempotency, and COD collection/remittance coupling.
- The local runner now validates the real POS → database projection → Storefront response directly through Worker code, including the Storefront `title` field shape, and verifies cleanup returns zero matching products.
- Added a separately guarded persistent Preview fixture workflow. It retains exactly 100 `UVS-SMOKE-FIXTURE-*` products with 500 variations for interactive smoke testing while keeping order creation disabled; each run still edits all fixtures, updates inventory, creates/deletes a temporary product, and proves Storefront parity with a prefix-scoped query.
- Fixed the POS-backed Storefront cart reconciliation path so it cannot silently enable backorders. Pancake projection rows now use `allow_backorder=false`, and a zero-stock regression proves the Storefront returns `over_limit` instead of accepting the line.
- Checkout quote and order creation now reject duplicate variation IDs before inventory holds, payment orchestration, or POS writes. This prevents repeated lines from collapsing into one unique hold while charging or ordering the summed quantity.
- Added `pancake-sandbox-commerce-canary.yml` and `pancake-sandbox-commerce-canary.mjs`: a one-order, Preview-only gateway canary that requires a short-lived exact-scope permit and refuses any courier fulfillment. This separates payment-sandbox evidence from the still-unverified real logistics-sandbox boundary.
- Added a readiness gate before the sandbox canary reads catalog data or creates an order; the canary now requires the dedicated Worker to report `status=ok`, `configuration=ready`, and `catalog.ready=true`.
- Added a provider-side fulfillment preflight to the sandbox canary. Before the one permitted order, it reads the exact Preview POS shop and requires every configured page to explicitly report `auto_create_order=false`; missing or enabled auto-fulfillment fails closed. Unit tests cover both accepted and rejected settings.
- Historical note: the earlier isolated sandbox Worker proposal was superseded. The current contract uses the existing Preview Worker and Preview database as the single sandbox, with a short-lived exact-scope permit and held logistics.
- Added `.github/workflows/github-governance-audit.yml` and `scripts/check-github-branch-protection.mjs`: a daily fail-closed audit of the live `main`/`dev` branch policies. It verifies required conversation resolution, strict status checks, linear history, admin enforcement, no force pushes/deletions, and the `main`-from-`dev` promotion check. A live API read currently passes for both branches.
- Fixed inventory parity to query each POS product explicitly instead of trusting the Storefront endpoint's first-100-product window. A fresh read-only run matched 501 POS variations to 501 Storefront variations with zero drift.

### Verification

- Local commerce safety suite passed: 136 tests, including the 1,000-event out-of-order POS catalog projection storm and the POS product-deletion projection regression.
- External-mutation safety suite passed: 11 tests, including 1,000 concurrent dev attempts with no production POS/payment transport access.
- Persistent Preview fixtures currently contain 100 products with 500 variations at quantity 7 for interactive smoke testing; a temporary product create/delete cycle also passed. No Production mutation was attempted.
- Local projection lifecycle passed with the bounded fixture set and successful reconciliation.
- Inventory parity now passes live against Preview with exact POS/Storefront counts, IDs, quantities, and availability after deriving POS sellability from Pancake hidden/locked/published flags.

### Blocked outside repo

- The direct Preview POS fixture set is present, but the hosted Preview fixture projection is currently stale and returns `pancake_catalog_stale`. Future GitHub lifecycle dispatches require the Preview environment to keep the protected `CRON_SECRET` synchronized with the Preview Worker; the deployment must also be refreshed before hosted parity can be credited.
- Preview Worker `/readyz` is healthy and catalog-ready, but the Preview Storefront health endpoint is still Vercel-auth protected (HTTP 401) from this environment.
- Production Worker responds, but its readiness response still omits the catalog-readiness contract; the production Storefront health endpoint was not reachable from this environment. Full external payment/logistics progression remains intentionally unverified; no production mutation was attempted.
- The retired dedicated sandbox Worker is intentionally not provisioned. The external payment canary targets the existing Preview Worker only; no second database or Worker is required.

### 2026-12-21 read-only deployment recheck

- Preview Worker `/readyz` returned HTTP 200 with database roles, catalog readiness, and complete configuration.
- Production Worker `/readyz` returned HTTP 200, but still omits the catalog-readiness and configuration contract required by the release gate.
- Preview Storefront health redirects to Vercel SSO; the final response is HTML rather than the JSON health contract.
- Production Storefront health is reachable at `www.uvmusicstore.shop`, but still reports storefront commit `b082dae9d0d231fed83ecc1c0b5539027e02cc9f`, which is older than the hardened worktree. No production mutation was attempted.
