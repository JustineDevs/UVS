# Operator notes: memory and production hardening

## Current audit snapshot — 2026-12-28

This section is the authoritative present-day evidence for this document. The
dated snapshots farther below are retained as history and must not be used as
current route, schema, deployment, or coverage counts.

- `pnpm run check:admin-openapi`: 81 route operations match the checked-in
  reference; 169 schemas are executable, 0 are heuristic, and 0 are unresolved.
- `pnpm run check:admin-openapi-source`: 298 operation hashes match the current
  route tree.
- `pnpm run check:route-ownership`: 94 API route files have explicit ownership;
  no unsafe Worker-origin database imports were found.
- `pnpm run check:route-state`: 58 page routes have loading and error
  boundaries. Static state signals are loading 58, empty 4, blocked 16,
  unauthorized 16, failure 58, retry 7, and success 14. This is source
  evidence; authenticated browser verification remains a separate requirement.
- PRs #108, #109, #110, and #111 were merged only after their required checks
  and unresolved-conversation gates passed. PR #110's Snyk workflow reports
  `not-configured` because `SNYK_TOKEN` is absent; it does not claim a Snyk scan.
- Preview Worker deployment evidence is read-only and commit-bound to
  `origin/dev`; provider-backed payment, logistics, and hosted interactive
  browser execution remain unproven unless separately recorded against the
  intended sandbox.

Run `pnpm run quality:contracts` and the focused browser/provider checks after
route, deployment, or integration changes. Do not replace this snapshot with
numbers copied from the historical sections below.

## Historical production checkpoint — 2026-10-01

This checkpoint described the earlier COD-only rollout and is retained for audit
history. It is not the current payment capability.

## Current runtime truth — 2026-12-26

The active checkout supports COD and configured HitPay online methods (QR Ph and
card). The Worker creates the payment attempt, verifies the signed HitPay
webhook, deduplicates delivery, and applies the payment transition idempotently.
The local Bruno state matrix covers duplicate delivery, late payment after
cancellation, out-of-order Pancake updates, invalid checkout gating, and
cancellation; the latest run passed 18/18 assertions. Production payment
availability still depends on the production deployment's explicit feature flags
and live HitPay credentials; do not infer it from this local evidence alone.

Production order creation is a server-to-server operation. The Next checkout
route validates the customer session and sends `X-Internal-API-Key` to the
Worker; the Worker rejects direct or incorrectly keyed order requests before
opening the database or calling Pancake. `INTERNAL_API_KEY` must therefore be
present in the Next deployment environment and as a Cloudflare Worker secret
in both Preview and Production. Never expose it as `NEXT_PUBLIC_*`.

## Historical verification snapshot — 2026-12-26

The local generation at that time produced 128 OpenAPI operations, 148 executable
schemas, 2 heuristic schemas, 0 unresolved schemas, and 278 matching
source hashes. The checked admin subset reports 80 route operations. This
section is retained for history and is superseded by the current audit snapshot
above.

The checked-in OpenAPI reference is generated from the current route tree. The
current contract reports 128 total operations, 148 executable schemas, 2
heuristic schemas, 0 unresolved schemas, and 278 matching source hashes; the
checked admin subset reports 80 route operations. Run `pnpm quality:contracts` after any
route change; do not hand-edit the generated YAML or PDF. When the local
`.env.local` and `.env.production` files are available, also run
`pnpm quality:contracts:local` to verify that the two real Supabase projects
remain separate.

Current local static gates pass. Knip is clean under `knip.json`. React Doctor
reports 47 actionable source warnings with 0 errors; generated `.next-dev`
source maps are excluded, and the analyzer's known Zod 4 compatibility
warnings are reported separately from the configured warning budget of 102.

Archived matrix evidence is not a release gate. The former verifier depended on
 removed OMX context snapshots and was retired; current release checks are the
 targeted contract, test, build, deployment-health, and private-route checks
 listed in the project scripts. Provider or deployed conditions still require
 fresh verification against the actual target environment.

The visual CMS editor now sanitizes `innerHTML`, `href`, and `src` property edits
before invoking component lifecycle handlers or serializing the live canvas.
This keeps preview behavior aligned with published CMS output and rejects
script/event-handler and executable URL payloads without weakening the existing
rich-text allowlist. Verified with `cms-page-builder-preview.test.ts` (4/4),
web typecheck/lint, contract checks, and the Worker suite (277/277).

## Safe local development

Use the single bounded launcher configured by the repository:

```bash
pnpm dev
```

Run `pnpm cleanup:dev` only when a previous run left a stale process behind.
The bounded launcher owns one local stack at a time: the storefront listens on
`127.0.0.1:3000` and the Wrangler Worker listens on `127.0.0.1:8787`.
`pnpm cleanup:dev` is the supported way to clear a stale stack before
restarting it. Ports `3008` and `3009` are not UVS development ports, and the
Worker inspector is disabled by default; `9229` must remain free unless an
operator explicitly starts a separate debugging session.

Local startup loads `.env.local` as the source of truth for Worker, database,
Supabase, and storefront routing values. If a prior shell exported deployment
values, restart the stack with `pnpm cleanup:dev && pnpm dev`; do not diagnose a
fallback storefront until `/api/health/sop` and the local Worker `/healthz`
both report the intended Preview tenant.

The launcher passes the bind addresses explicitly rather than relying on
framework defaults. This keeps the local commerce and admin surfaces off the
LAN and prevents a second UVS checkout or ad-hoc Next process from being
mistaken for the verified storefront.

The web child receives `--max-old-space-size=1536`; the local Worker receives 768 MB. For attribution, run a bounded probe instead:

```bash
UVS_MEMORY_PROBE_DURATION_MS=900000 \
UVS_MEMORY_PROBE_INTERVAL_MS=5000 \
pnpm diagnose:dev-memory
```

The probe emits JSONL samples with the process tree, aggregate RSS, data-segment proxy, and HMR/full-reload/error counters. It forwards child output and stops the process group at the duration limit. It is a local development tool only; it is not imported by Next, the Worker, or Vercel functions.

Port/process hygiene note: the preserved listener on port 3002 is not this workspace. Its process cwd is `/home/justine/Downloads/MyWebsite/Portfolio V2`, its child reports Next 14.2.35, and a request serves the JustineDevs Portfolio application. Do not use port 3002 as UVS storefront evidence. Start this workspace on an explicitly selected free port and verify the process cwd before attributing memory, routes, or HMR behavior to UVS. It was not terminated during this audit because the session requested preservation of running frontend/backend processes.

For an in-process snapshot, start the web app with `UVS_DEV_DIAGNOSTICS=1` and `STOREFRONT_INTERNAL_DIAGNOSTICS_SECRET=<local-secret>`, then request `/api/internal/dev-diagnostics` with `x-internal-secret: <local-secret>`. It returns bounded Node RSS/heap/external memory, a short event-loop-delay sample, and active SSE-client count. The route returns 404 in production, without the explicit flag, or without the secret; it is not a production observability endpoint.

The latest persisted direct-process 15-minute idle probe completed normally after 900,008 ms with 180 samples. Peak aggregate process-tree RSS was 1,600.1 MiB across the Next/Worker/esbuild/workerd stack, with zero Fast Refresh, full-reload, or error counters. This proves bounded idle/startup behavior only; it is not a substitute for repeated interactive CMS edits.

The probe now has a fail-safe aggregate RSS limit: `UVS_MEMORY_PROBE_MAX_TOTAL_RSS_MIB` defaults to 6000 MiB and terminates the supervised process tree with `rss-threshold` before the host approaches the observed ~6.8 GiB crash path. A Webpack CMS browser soak on 2026-09-20 was intentionally stopped at 6835.6 MiB after cold compilation; `next-server` was 4351.9 MiB and browser workers were the next-largest consumers. It produced no HMR/full-reload/error signal, so the remaining problem is cold development compilation/process pressure, not a proven editor-loop leak. The scope-aware probe now includes transient systemd development scopes; its 60,009 ms run peaked at 1526.8 MiB across Next/Worker/esbuild/workerd, with zero Fast Refresh/full-reload/error events and clean supervised shutdown. The latest persisted direct-process run completed the full 900,008 ms duration at 1,600.1 MiB peak with zero refresh/reload/error events. This closes the idle-process duration gap; an interactive CMS memory soak remains unverified.

Evidence freshness note: the current checkout evidence includes deterministic
HitPay signing/reconciliation simulations and POS reconciliation. Hosted
provider and live fulfillment behavior still require fresh verification against
the actual target environment.

A fresh 60-second bounded Next-launcher probe on 2026-09-21 completed normally with a 3-process tree, zero HMR/full-reload/error events, and a 564.8 MiB aggregate RSS peak. The Next child stabilized around 399–445 MiB during idle startup and the probe terminated the process group cleanly at the duration limit. This is startup/idle evidence only; it does not satisfy the still-open interactive CMS-edit soak.

Development now defaults to Turbopack through `UVS_DEV_NEXT_BUNDLER=turbo`; `UVS_DEV_NEXT_BUNDLER=webpack pnpm dev` is the compatibility fallback. The former Turbopack blockers were repaired: the human sitemap page is `/site-map`, `/sitemap.xml` is the machine sitemap, generated CSS uses syntax supported by both bundlers, and instrumentation has no direct Edge-visible Node APIs. The complete canonical CMS file passes 5/5 under Turbopack, and the focused stateful editor flow passed 10/10 repetitions over 4.3 minutes. The earlier 30-repeat/15.3-minute dev-mode run reached 27/30 before Fast Refresh transport/reload failures and fixture cleanup drift. After bounded Worker mutation timeouts, transient-request retry, exact CMS-page snapshot/restore, and a 200-node-cap fixture guard, the same production-mode Worker-backed flow passes 15/15 repetitions in 5.0 minutes. This proves repeated authenticated editor mutation/restore for this flow, not a leak-free telemetry-backed 15-minute memory soak. Keep the bounded probe enabled and do not raise the heap cap to mask cold-compile pressure.

The CMS browser flow now launches and reaches the real builder after installing the pinned Playwright Chromium runtime. The E2E heap-budget override and localhost/127.0.0.1 CSP preview-origin mismatch are fixed; the complete canonical CMS file passes 5/5, covering preview selection, inspector geometry, slot mutation/drag-drop, undo/redo, persisted save/reload, page publish/mutation preservation, global header editing, and live builder tabs. No interactive CMS memory soak is claimed yet.

Stop the run immediately if aggregate RSS approaches available host memory, swap begins growing rapidly, or the kernel reports an OOM precursor. Do not collect heap snapshots during host pressure. After a crash, preserve:

```bash
journalctl -k -b --no-pager | rg -i 'oom|out of memory|killed process|next-server'
```

For the CMS reproduction, record one baseline sample, edit the same draft repeatedly for up to 15 minutes, then compare the web/Worker process rows with browser renderer memory. Do not run build, typecheck, E2E, and dev watch processes concurrently.

## Verification order

```bash
pnpm --filter @universal-music-store/web exec tsx --test \
  src/lib/auth-cache.test.ts \
  src/lib/admin-sse-hub.test.ts \
  src/lib/admin-rate-limit.test.ts \
  src/app/api/admin/inventory/stream/route.test.ts \
  src/components/cms/cms-page-builder-preview.test.ts

pnpm --filter @universal-music-store/web exec eslint src/lib/auth.ts \
  src/lib/admin-sse-hub.ts src/app/api/admin/sse/route.ts \
  src/app/api/admin/inventory/stream/route.ts src/lib/admin-rate-limit.ts \
  src/components/cms/CmsPageBuilder.tsx

NODE_OPTIONS=--max-old-space-size=1536 \
  pnpm --filter @universal-music-store/web exec tsc --noEmit --pretty false -p tsconfig.json
```

Run the Worker test/typecheck and full release gates sequentially after the current dirty migration has a tracked source of truth. Provider-backed checks must use documented credentials and must not be simulated with empty secrets.

## Deployment/source-of-truth rule

The live Vercel project is `universalmusic` and its current project configuration uses root `apps/web`, matching the current local migration. Keep deploy and promotion decisions tied to a reviewed commit; this checkout remains dirty and is not by itself deployment provenance.

Production health checks currently used:

```bash
curl -fsSIL https://uvmusicstore.shop/
curl -fsS https://uvmusicstore.shop/api/health
```

The current read-only Vercel smoke is aligned with the local contracts: `/api/health` returns 200, `/api/cron/back-in-stock` returns 401 without its secret, retired `/track` and `/errors/404` paths return 404, and `/maintenance-old` returns 404. `/api/admin/inventory` is intentionally absent from the current route tree and returns 404. Do not weaken the local 401/403 contract or treat public health 200 as proof that an arbitrary dirty checkout is deployed.

## SQL and data safety

Pancake POS owns external commerce data; `APP_DB_URL` owns platform, CMS, RBAC, audit, and read-projection data. Run `EXPLAIN (ANALYZE, BUFFERS)` only against a safe representative environment. Do not add an index or rewrite a transaction based on static grep alone, and do not run mutating diagnostics against production.

Database migration targeting is explicit. Check or apply the Worker-owned ledger
against Preview with `pnpm db:check:worker` or `pnpm db:migrate:worker`; target
Production only with `UVS_ENV_FILE=.env.production pnpm db:check:worker` or
`UVS_ENV_FILE=.env.production pnpm db:migrate:worker`. Both environments must
report the same applied platform migration count and a schema-verified Worker
ledger before deployment.

## Rollback

All changes in this pass are local working-tree changes. Revert only the specific hardening files through the normal review workflow after identifying the regression; do not use `git reset --hard`, broad checkout, or recursive deletion because this workspace contains unrelated migration work. If the dev probe itself causes overhead, stop the wrapper; it has no application-side state.

## Known release blockers

- The hardened branch is clean after its verified commits; any future dirty migration snapshot must be treated as unverified until its replacement files are tracked and the changed-file checks pass.
- Vercel commit/source provenance is not fully reconciled: the public storefront currently reports an older deployment commit than this hardened branch, and production Worker readiness omits the current configuration fields. Treat the live deployment as stale until the reviewed `main` commit is deployed and the commit-matching health contract passes.
- Production traffic/cardinality mapping is unavailable; safe read-only SQL EXPLAIN evidence is now recorded for both configured databases.
- Full provider-backed commerce/security/E2E verification remains environment-dependent; the canonical CMS flow and a 15/15 production-mode repeated editor flow are green, while telemetry-backed memory soak remains an open measurement.

## Current verification snapshot (2026-09-20; historical)

- `pnpm typecheck`: passed for web, Worker, SDK, and mail packages.
- `pnpm --filter web test`: 539 passed, 0 failed.
- Fresh web regression run after the latest response-contract, device, and JSON-LD hardening: 539 passed, 0 failed.
- `pnpm test:backend:worker:all`: 260 passed, 0 failed.
- `pnpm --filter web lint`: passed.
- `pnpm check:admin-openapi`: 280 generated operations; the checked admin subset reports 196 matches.
- `pnpm run check:admin-openapi-source`: 603 operation/schema source hashes match the current route tree.
- `pnpm check:audit-triage`: passed with no vulnerabilities.
- `pnpm build`: passed; webpack still reports 113 KiB and 267 KiB CMS strings in its persistent cache, so the visual-editor bundle remains an optimization target rather than a zero-warning result.
- `pnpm check:route-state`: passed; all 58 current App Router pages have a generated static inventory for loading, empty, blocked, unauthorized, failure, retry, and success signals, plus loading/error boundaries (58/58 each). This is static source evidence and still requires authenticated browser state verification.
- Latest Worker migration coverage: 282 Worker tests passed, including authenticated and bounded Worker-owned admin/storefront reads plus bounded Resend transport coverage.
- Historical route ownership inventory (2026-09-20): 205 API route files; 19 `web-platform-database` routes remained migration work, including 14 admin routes. Current generated ownership is verified separately by `pnpm check:route-ownership` and must be used for present-day counts.
- Worker SQL bounds: public blog 100, category content 500, sitemap 5,000, regions 100, collection products 500, receipt items 500, and staff grants 100; shared admin/customer offsets clamp at 100,000. Workers accept only the role-specific `APP_HYPERDRIVE`/`APP_READ_REPLICA_HYPERDRIVE` bindings; a generic or retired commerce binding is not supported.
- Long memory evidence: bounded idle probe completed at 15 minutes, 1,325.3 MiB peak aggregate RSS, zero runtime error/reload counters, and no OOM record during the measured window.
- Turbopack CMS evidence: canonical authenticated flow passed 5/5; the focused repeated editor flow passed 10/10 over 4.3 minutes. The successful repetition run did not collect process-RSS telemetry, so the 6,000 MiB guard was not used as a memory conclusion.
- Campaign execution reads segment members, consent, and sent-recipient state in deterministic 500-row pages instead of loading whole tables into one Worker/job isolate.
- Critical POS/catalog failure responses use stable safe codes (`POS_*`, `CATALOG_UNAVAILABLE`) rather than raw exception messages.

The OpenAPI generator records source hashes. The current reference contains 148 executable schema entries, 2 heuristic entries, and 0 unresolved entries across 128 generated operations. Every operation discloses that permission, tenant-scope, and replay metadata is source-inferred until executable route metadata tests exist; keep generated OpenAPI and runtime contracts synchronized in every route change.

Older migration snapshots in this document mention deleted legacy route files and
untracked replacement Worker/web files; those statements are historical. The
current source-of-truth is the tracked hardened branch, while source-to-hosted
deployment reconciliation remains an external release gate.

## Latest local evidence (2026-09-21)

Historical snapshot (2026-09-21; superseded by the 2026-09-27 snapshot above): route ownership was 205 files, OpenAPI was 276 operations with 193 checked admin matches and 594 source hashes. It does not represent the current contract.

Historical snapshot (2026-09-21; superseded): the earlier migration evidence reported 276 OpenAPI operations, 193 checked admin matches, and 594 source hashes. Use the current authoritative snapshot at the top of this document for present-day counts and verification status.

The payment-recovery cron route authenticates before creating its service client or querying storage. This preserves the 401 contract when secrets or database configuration are absent; the current Vercel deployment now returns 401 for the missing-secret probe.

The corrected UVS runtime was independently launched from `apps/web` on isolated port 3011 with Next 15.5.24/Turbopack: cron without a secret returned 401 and health returned 200. The temporary runtime was stopped after verification. Port 3002 remains excluded from UVS evidence because it serves the unrelated Portfolio V2 process.

Error handling is provided by the shared root and public-layout error boundaries. Retired generic `/errors/{code}` pages are not part of the current route tree, so protocol status pages cannot be reached as ordinary successful page routes.

Webpack may report 113 KiB and 267 KiB serialized strings from generated visual-editor capture data. Those registries are editor-only and dynamically loaded; the build keeps the CMS builder out of shared chunks. Treat the warning as cache-build overhead, not proof of a storefront memory leak, and remeasure bundle composition before changing generated provenance data.

The latest bounded web TypeScript diagnostic completed in 2.41 seconds over 2,873 files and used 517,732 KiB of compiler memory. This is a one-shot measurement, not a watch-mode or host-OOM claim; repeat it after any tsconfig or dependency-graph change.

The dev config now declares the Turbopack alias section explicitly, eliminating the Next warning about webpack-only configuration on the Turbopack launcher. Package-specific pnpm-store aliases remain webpack-only because Next 15 Turbopack treated those absolute targets as relative server imports; the isolated 60-second probe starts cleanly with no module-resolution errors.

Vercel connector evidence confirms the `universalmusic` Next.js project has READY `dev` preview deployment `c97937c` and READY `main` production deployment `81aada3` from `JustineDevs/UMS`. Local source-to-deployment reconciliation remains open because this checkout is dirty and must be mapped non-destructively before local files are presented as deployed proof.
