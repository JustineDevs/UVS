# Vercel Deployment (Unified Web App)

This runbook covers the unified Next.js web application on Vercel. It serves both customer-facing storefront routes and protected admin routes. Production also requires the reachable **Cloudflare Worker backend** configured by `API_URL`, **Supabase** (for CMS, staff RBAC, and related platform data), and the protected operations scheduler described below. The backend deployment contract is in `wrangler.jsonc`.

The canonical Worker origins are the named environment-specific `workers.dev`
URLs declared as `PUBLIC_WORKER_URL` in `wrangler.jsonc`. `workers_dev: true`
is intentional for this deployment topology: Vercel and provider callbacks use
those stable Worker origins. Do not substitute a preview origin for production,
or register the storefront/Vercel origin as a backend callback.

Run the read-only backend smoke matrix after a Worker deployment:

```bash
pnpm backend:worker:smoke
```

It checks both configured preview and production Worker URLs for Worker-native
health, both Hyperdrive database roles, a catalog read, and unauthenticated
admin rejection. Set `UVS_WORKER_SMOKE_URLS` to a comma-separated HTTPS list
when checking a different deployment. This does not prove provider webhooks,
queue retries, writes, rollback, restore, or payment reconciliation.

After promoting `dev` through the reviewed pull request into `main`, run the
manual GitHub Actions `worker-smoke` workflow against the promoted Worker URL.
It is intentionally manual and does not add Vercel Cron or mutate production
data.

Use `/healthz` only for process liveness and `/readyz` for dependency-aware
readiness. The storefront `/api/health` endpoint is also liveness-only; use
`/api/health/sop` when the monitor must validate the Worker readiness contract.

If Vercel Deployment Protection is enabled for the Preview domain, configure
the repository secret `VERCEL_AUTOMATION_BYPASS_SECRET` in the GitHub Actions
Preview environment. The deployed-health and Worker-deploy workflows send it
only as the `x-vercel-protection-bypass` request header. Do not disable Preview
protection or place this value in a Vercel client-visible variable. Without the
secret, the health gate must remain red on HTTP 401 rather than treating a
protected Preview as healthy.

## Required Environment Variables

Set these in Vercel → Project → Settings → Environment Variables. Without them, customer-facing catalog routes show "Catalog service unavailable" or "Invalid URL".

| Variable | Description | Example |
|----------|-------------|---------|
| `API_URL` | Deployed Cloudflare Worker API origin; must equal the environment's `PUBLIC_WORKER_URL` | `https://uvs-backend-production.<account>.workers.dev` |
| `SUPABASE_URL` | Server-side Supabase URL for auth, staff membership, and tenant resolution | Preview Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Server-side publishable key used to validate the Supabase session | Preview Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Server-only key for admin-side membership and platform-data reads; never expose it to the browser | Preview Supabase secret key |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser Supabase URL; must point to the same Preview project as `SUPABASE_URL` | Preview Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser publishable key for the same Preview Supabase project | Preview Supabase publishable key |
| `JWT_SECRET` | Server-to-Worker admin bridge signing secret; must match the Preview Worker secret | Preview-only JWT secret |
| `AUTH_SECRET` | Server-side auth/CSRF signing secret | Preview-only auth secret |
| `DEFAULT_ORGANIZATION_ID` | Default Preview tenant scope used by server-side CMS/admin helpers | `uvs-preview` |
| `ADMIN_ALLOWED_EMAILS` | Explicit owner/admin allowlist used during staff projection | approved Preview operator email(s) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Browser-restricted key for Maps JavaScript API and Places API address search | `AIza...` |
| `NEXT_PUBLIC_GOOGLE_MAP_ID` | Google Maps map ID required by the address picker and Advanced Marker | `map-id` |

Do not set retired commerce-provider storefront variables. The web application
talks to the Cloudflare Worker through `API_URL`; the Worker reaches the
Pancake integration through its configured runtime boundary.

For production checkout address search, restrict the Google browser key to the
storefront origins (`https://uvmusicstore.shop/*` and the approved
preview origin when needed), and enable only Maps JavaScript API and Places API (New).
Never commit or paste the browser key into the repository or chat. See
`docs/operations/google-maps-checkout.md` for the complete checkout behavior.

---

## Node.js Version

The project requires Node 22 or newer (below 25). Set in Vercel: **Settings → General → Node.js Version → 22.x**.
The unified web app declares the same `engines.node` range and `.nvmrc`/`.node-version`; Vercel should pick 22.x. Keep the deployment runtime aligned because the pinned Wrangler release requires Node 22 or newer.

Production customer-facing links should resolve to `https://uvmusicstore.shop` unless a route-specific origin is documented elsewhere. DNS is an external release prerequisite: verify the domain's current records in Vercel and at the registrar before changing them. Do not copy DNS values from this document if Vercel displays different target records. After the registrar points the apex, `www`, and `preview` names to the intended Vercel project, run `vercel domains verify uvmusicstore.shop` and complete the TLS, API, and checkout smoke checks before calling the public release live.

Vercel environment mapping:

| Vercel environment | Git source | Runtime contract |
| --- | --- | --- |
| Development | local CLI / local checkout | `dev` values; localhost origin |
| Preview | `dev` branch | `dev` values; `preview.uvmusicstore.shop` |
| Production | `main` branch | production values; `uvmusicstore.shop` |

Preview and Development must not import production secrets. `API_URL` must
point to `uvs-backend-preview` for Development/Preview and to
`uvs-backend-production` for Production.

The Preview web variables above are required for protected owner/admin routes;
the Worker readiness endpoint cannot prove that Vercel can validate a browser
session or mint the internal admin token. After changing any Preview variable,
create a new Preview deployment and rerun `/admin/users`, `/admin/roles`,
Integration Health, Runtime Settings, and the storefront cart before crediting
the protected domain as green. Do not copy Production Supabase or JWT values
into Preview.

## Scheduled Operations

Vercel does not own the Worker operations cadence. Production scheduled calls are
made by `.github/workflows/storefront-cron.yml` every minute. Configure the
repository secret `STOREFRONT_CRON_SECRET`; the Worker validates it as the
bearer token for each protected task. The workflow currently invokes campaign
execution, media cleanup, Pancake catalog inbox sweeping, Pancake catalog
reconciliation enqueueing, and back-in-stock processing. The catalog
reconciliation task enqueues eligible enabled organization/shop bindings; the
queue consumer performs the paginated POS import and projection update.

---

## Required Settings

### 1. Root Directory
```
apps/web
```
**Path:** Settings → General → Root Directory
No leading or trailing spaces.

### 2. Include source files outside of the Root Directory
**Must be enabled** for monorepo workspace dependencies.
**Path:** Settings → General → Root Directory → Edit → enable the option

Without this, Vercel cannot access parent `packages/` and the build may produce an incomplete output → 404.

### 3. Framework Preset
Set to **Next.js** (or leave auto-detect if it picks it up).
**Path:** Settings → General → Framework Preset

---

## Build & Output

- **Install:** `cd ../.. && pnpm install` (from repo root for workspace)
- **Build:** `cd ../.. && pnpm exec turbo run build --filter=@universal-music-store/web`
- **Output:** `.next` in `apps/web` (auto-detected for Next.js)
