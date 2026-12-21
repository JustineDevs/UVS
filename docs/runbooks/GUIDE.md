# How to Obtain Credentials

Step-by-step guide for non-technical users. Each section explains where to go, what to click, and whether payment or verification is required.

---

## Cloudflare Workers (Backend)

**URL:** https://dash.cloudflare.com

**What you get:** The Wrangler-managed public backend at the Worker URL configured in `API_URL`. Worker-native route handlers execute commerce and compliance contracts directly.

The backend runs as a Worker with Hyperdrive and Cloudflare Queues.

**Steps:**

1. Install Wrangler or use `pnpm dlx wrangler` and run `wrangler login`.
2. Configure the required Worker secrets listed in the Cloudflare deployment checklist. Route handlers run in the Worker runtime; no separate commerce origin is configured.
   The `AUTH_SECRET` value must match the Vercel server-side `AUTH_SECRET`; it authenticates signed storefront-to-Worker forwarding for cart abandonment and review CSRF assertions. Receipt uploads additionally require `SUPABASE_STORAGE_URL` (or `SUPABASE_URL`) and `SUPABASE_SECRET_KEY`. Keep these as Wrangler secrets, never vars.
   Before deployment, the repository checks that the Worker has `AUTH_SECRET`, `CMS_ADMIN_JWT_SECRET`, `CRON_SECRET`, `HITPAY_API_KEY`, `HITPAY_SALT`, `INTERNAL_API_KEY`, `JWT_SECRET`, `PANCAKE_POS_API_KEY`, `PANCAKE_POS_API_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SUPABASE_SECRET_KEY`, and `SUPABASE_URL`.
3. The `worker-deploy` workflow automatically deploys the Preview Worker after a push to `dev`; manual dispatch remains available for an explicitly selected target.
4. Replace the production organization placeholder in `wrangler.jsonc` with the real production organization ID before deploying. The repository intentionally refuses `e2e`, test, local, development, or placeholder tenants.
5. Merge production only through the reviewed `dev` to `main` pull request. A push to `main` automatically deploys the Production Worker; the workflow refuses any target/branch mismatch and runs `pnpm release-gate --include-e2e --no-report` before touching secrets or deploying.
6. Verify `${API_URL}/healthz` returns HTTP 200 before pointing Vercel at it.

The GitHub Actions `worker-deploy` environment must contain the Cloudflare API
token/account ID, application database URL, and the Worker runtime secret names
listed above. Production additionally requires the production organization ID
plus Resend and Upstash credentials. The workflow synchronizes the runtime
secrets through Wrangler's standard input path, verifies only their names, and
fails before migration or deployment when any value is missing. Secret values
are never printed.

Do not put database URLs, JWT secrets, cookie secrets, provider keys, or Supabase service keys in Wrangler `vars` or git. Secrets are injected at runtime. The Worker must not receive direct database credentials.

---

## Payments

Checkout supports cash on delivery through Pancake POS and online payments through HitPay.
HitPay card payments use the `card_cybersource` method and QR payments use
`qrph_netbank`. HitPay creates the hosted checkout, while the Worker verifies HitPay
webhooks before updating the order projection.

Configure `HITPAY_API_KEY` and `HITPAY_SALT` only in the Worker environment. Keep the
HitPay method list aligned with the methods enabled in the HitPay merchant account.

For cash on delivery, Pancake POS remains the authority for collection and fulfillment.

---

## Shipment Tracking

**URL:** Use the configured tracking provider dashboard.

**What you get:** API key for shipment tracking (e.g. J&T Express Philippines).

**Payment required?** Free tier available. Paid plans for higher volume.

**Steps:**

1. Go to the configured tracking provider dashboard and sign up or log in.
2. In the left menu, go to **App Center** or **Settings** → **API**.

**Repo-specific integration notes:** see [J&T Integration Map](./JNT-INTEGRATION.md) for the current carrier boundary model, reference pattern, and verification checklist.

---

## Summary: Do I Need to Pay?

| Service      | Signup fee | To get API keys      | For live transactions  |
|-------------|------------|----------------------|------------------------|
| Cloudflare Workers | Yes | Cloudflare account, domain, Hyperdrive, and Queues | Worker route, database, queue, and provider checks |
| Cash on delivery | No      | Pancake POS credentials | Collected through Pancake POS fulfillment |
| HitPay online payments | HitPay account | Worker API key and webhook salt | Card or QR payment confirmation via webhook |
| Tracking service | No      | Free tier OK         | Paid for higher volume |

Configure these credentials in Cloudflare Workers or Vercel without committing secrets to the repository.

## Production env files

- `/.env.local` is for development only.
- `/.env.production` mirrors the production host configuration without localhost origins.
- Use `https://uvmusicstore.shop` for public and admin links served by the unified web app unless a route-specific override is documented elsewhere.
