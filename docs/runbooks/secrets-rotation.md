# Secrets rotation (integrations)

Cash on delivery itself requires no payment-provider credentials. Online card and
QR Ph/Instapay checkout uses HitPay when the environment flags and credentials are
enabled. Keep HitPay sandbox credentials and endpoints in development/preview only;
production must use the live HitPay endpoint and a separate production API key and
webhook salt. Never treat a browser return URL as payment confirmation.

## HitPay online payments

Rotate `HITPAY_API_KEY` and `HITPAY_SALT` together. `HITPAY_API_KEY` authenticates
server-side payment-request creation and status lookup. `HITPAY_SALT` verifies the
raw-body signature on `/webhooks/hitpay`.

1. Create or rotate the credential in the correct HitPay environment.
2. Update the matching protected GitHub Actions environment secret; do not commit
   the value or place it in Wrangler `vars`.
3. Run the deployment workflow so the Worker secret is synchronized by name.
4. Confirm `/readyz` reports `configuration: ready` and `missingConfigurationCount: 0`.
5. Run a sandbox payment and verify the webhook changes only the matching order,
   amount, currency, and payment reference. Verify duplicate delivery is harmless.
6. For production, repeat with the live endpoint only after the production
   credentials, webhook URL, and merchant method configuration are approved.
## Shipment tracking provider

Update the tracking webhook signing secret in env; restart services that consume it.

## Supabase secret key

`SUPABASE_SECRET_KEY` is used by admin and storefront server code for platform data writes (not for Worker commerce requests). This key has full table access and must be rotated on a regular schedule (recommended: quarterly or after any suspected leak).

### Rotation steps

1. Sign in to [Supabase Dashboard](https://supabase.com/dashboard) and navigate to **Project Settings > API**.
2. Under **Secret key**, click **Regenerate** (confirm the prompt).
3. Copy the new key value.
4. Update every environment that uses this key:
   - Vercel: `vercel env rm SUPABASE_SECRET_KEY production && vercel env add SUPABASE_SECRET_KEY production`
   - Cloudflare Workers: rotate the target Worker explicitly, for example:
     `printf '%s' "$NEW_VALUE" | pnpm exec wrangler secret put NAME --name uvs-backend-preview`
     or use `--name uvs-backend-production` for production. Deploy only the
     environment whose secret changed.
   - Local `.env.local`: replace the value; do not commit to git.
5. Deploy or restart the affected services (admin, storefront server functions).
6. Verify the old key returns 401 on any test request.

### Incident response (key leaked)

1. Regenerate immediately in Supabase Dashboard.
2. Rotate all environments within 30 minutes.
3. Review Supabase audit logs for unauthorized access since the suspected leak time.
4. File an internal incident report with timeline and remediation.

### Named owner

The designated security contact owns the rotation calendar. If no contact is set, the project lead assumes responsibility. The rotation schedule must be documented in the team wiki.

---
