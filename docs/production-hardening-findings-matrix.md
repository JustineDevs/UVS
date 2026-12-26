# Production hardening findings matrix

This is the current verification register for the historical corrected audit. It replaces historical assumptions with live-tree evidence. A finding is only marked closed when the behavior is implemented in the active `apps/web` / `workers/backend` topology and covered by a focused check.

| Finding | Current result | Evidence / boundary |
| --- | --- | --- |
| A. Compliance export and erasure | Closed in the active Worker path | `workers/backend/src/compliance.ts` exports bounded orders, flattened order items, shipping-address entries, and payment attempts; erasure anonymizes the order projection and clears payment-provider payloads; retention clears old projection addresses. `workers/backend/src/compliance.test.ts` covers the query contract. Accounting order rows are retained by design. |
| B. Loyalty changing checkout totals | Not a live product contract | The current storefront supports COD and configured HitPay methods, but has no customer loyalty redemption route or loyalty UI. Promotions are the supported checkout adjustment path in `workers/backend/src/promotions.ts`; no second pricing system is allowed. |
| C. Campaign execution | Closed | `workers/backend/src/campaigns-cron.ts` queues scheduled/manual execution, claims durable jobs with `SKIP LOCKED`, sends only to subscribed recipients, uses Resend idempotency keys, records attempts, and retries with bounded exponential backoff. `campaigns-cron.test.ts` covers queueing, delivery, retry, and malformed payloads. |
| D. CMS experiment consumption | Closed in the active path | `/store/experiments` is tenant-scoped and time-window filtered; `packages/platform-data/src/cms-storefront.ts` reads it through the Worker; `CmsExperimentAssigner` applies the selected variant's safe text/link/image props and style tokens to the matching rendered CMS component, while recording impressions. |
| E. Payment recovery scheduling | Intentional Worker/GitHub contract | `.github/workflows/storefront-cron.yml` is the scheduler for the Wrangler Worker. It invokes every Worker cron task with a protected secret and the contract script checks workflow/Worker task parity. Vercel cron is not part of this deployment topology. |
| F. Strict checkout E2E gating | Closed for deterministic browser proof; hosted provider truth remains separate | `pnpm test:e2e:critical` runs deterministic local commerce and admin/security journeys, and its strict fixtures fail when required prerequisites are missing. The Worker-promotion workflow runs `pnpm release-gate --include-e2e --no-report` with the selected target database, while the branch/PR release-gate workflow deliberately runs without database-backed E2E so untrusted pull requests cannot receive or mutate environment credentials. Hosted PSP payment, provider webhook, and real fulfillment truth remain separate external checks. The historical `.github/workflows/e2e-release-gate.yml` was removed during the unified `apps/web` migration and must not be described as active. |
| G. Supabase Realtime admin freshness | Obsolete for the active data owner | Orders and inventory are read/mutated through Worker/Hyperdrive projections, not Supabase client tables. Adding `postgres_changes` to the admin would subscribe to the wrong source of truth. Freshness is provided by the Worker read path and explicit reconciliation/saga cron jobs. |
| H. Production error tracking | Operationally split by runtime | Browser errors are logged by the application error boundaries; Worker failures emit structured request IDs and Cloudflare runtime logs. Provider credentials and retention remain deployment configuration, not a code stub. |
| I. Durable background jobs | Closed for identified long-running paths | Webhooks, notifications, catalog reconciliation, order saga outbox, back-in-stock, and campaigns have durable queue/database job records, idempotency, retry, and dead-letter/failure states. No new third-party job framework is justified while the existing Worker queue and `background_jobs` contract are active. |
| J. Distributed rate limiting | Closed when remote configuration is present | `apps/web/src/lib/storefront-api-rate-limit.ts` uses Upstash Redis REST as the shared fixed-window counter and has a bounded in-process fallback for an outage or local development. The fallback is intentionally fail-open for availability and is not presented as a distributed guarantee. |

## Remaining external verification

Live read-only smoke checks now prove both deployed Worker environments, their
Preview/Production Hyperdrive database bindings, database readiness, catalog
projection, public metadata, and CMS home responses. The repository now also
has `pnpm check:external-integrations`, a non-mutating deployment check for
Resend credentials and Upstash reachability. The latest explicit
`.env.production` check rejects the configured Resend credential with HTTP
401; no email or Redis mutation is performed. The deployment environment must
be checked independently because local env files are not authoritative for
hosted secrets. A real
non-production Pancake order/webhook/fulfillment cycle remains a separate
external release gate. DNS/Vercel/TLS routing is covered by the latest
read-only canonical-host smoke, but should be repeated after domain changes.
The application paths fail closed or report an explicit
configuration error where the external operation is required.
