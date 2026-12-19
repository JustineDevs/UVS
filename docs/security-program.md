# Security program (operator checklist)

This document is the **live** counterpart to archived notes under `output/full-application-audit/`. It encodes what the repo enforces in CI and at boot.

## 1. Payment policy (Cloudflare Worker environment)

- **Payment methods are split by authority.** COD is created and collected through Pancake POS; online card and QR payments use HitPay hosted checkout and verified Worker webhooks.
- **Payment-provider credentials are Worker-only.** Keep HitPay keys and webhook salt out of the storefront bundle and browser environment.
- **Storefront** must not bundle server-only secrets (`scripts/stress-test/tools/check-storefront-client-boundary.mjs`).
- **Order-state reconciliation** remains part of production readiness: COD orders must be idempotent, auditable, and linked to the POS order state.

## 2. Automated gates (CI and release)

| Check | Script / workflow |
| --- | --- |
| Dependency audit triage | `scripts/stress-test/tools/check-audit-triage.js` (document highs in the active security runbook) |
| Storefront client bundle (no server secrets) | `scripts/stress-test/tools/check-storefront-client-boundary.mjs` |
| Legacy DB migrations vs commerce tables | `scripts/stress-test/tools/check-commerce-migration-boundary.mjs` |
| Admin API routes must show staff or internal guard patterns | `scripts/stress-test/tools/check-admin-api-staff-guard.mjs` |
| Unit tests (incl. Worker env validation, admin webhook policy) | `pnpm test`, `pnpm release-gate` |

GitHub Actions workflow: `.github/workflows/security-audit.yml`.

## 3. Internal and staff surfaces

- **Worker** internal routes: `INTERNAL_API_KEY` is required for protected service-to-service requests in production (`workers/backend`).
- **Admin** App Router APIs: expected to call `requireStaffSession`, `getAdminSession` (Supabase Auth SSR plus platform RBAC), or an approved internal/HMAC pattern (enforced by `check-admin-api-staff-guard.mjs`).
- **Channel webhook** (`/api/integrations/channels/webhook`): when a channel tenant is enabled, `CHANNEL_WEBHOOK_SECRET`, `CHANNEL_TENANT_KEY`, and the channel allowlist are required in that deployment; requests fail closed with `503` when the integration is not configured. HMAC is verified with constant-time compare (`channel-webhook-signature.ts`). Do not add these values to a deployment until a channel provider is intentionally onboarded.

## 4. Ongoing work (not fully automatable)

- E2E checkout per enabled PSP and webhook deduplication (see `output/full-application-audit/gap_register.md` C1).
- Secret key for Supabase: treat as high privilege; rotate on schedule, audit access logs where available.
- Periodic RLS and rate-limit review on public storefront routes when migrations change policies.
- Secret redaction review when logging admin API errors.

Staff admin sign-in is **Google-only** on `/sign-in`. E2E credentials exist only on `/sign-in/e2e` when `NODE_ENV=development` and E2E env is set (`admin-allowed-emails.ts`).

## 5. References

- `docs/data-ownership.md` and `packages/database/src/data-boundaries.ts` for APP/Pancake ownership boundaries.
- `workers/backend/wrangler.toml` and the Worker environment validation for production secret rules.
