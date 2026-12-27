# GitHub Deployment Environment Synchronization

This repository deploys the backend only from protected environment/branch
pairs. The audit checks environment names, branch policies, administrator
bypass, and secret **names**. It never reads or prints secret values.

| GitHub environment | Allowed branch | Worker target | Data boundary |
| --- | --- | --- | --- |
| `Preview` | `dev` | `uvs-backend-preview` | Preview database, `uvs-preview`, Pancake shop `1943092442`, HitPay sandbox |
| `Production` | `main` | `uvs-backend-production` | Production database, `uvs-production`, Pancake shop `430189493`, HitPay live |

## Required GitHub secret names

`Preview` requires:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
APP_DB_URL
AUTH_SECRET
CMS_ADMIN_JWT_SECRET
COURIER_TELEMETRY_SECRET
CRON_SECRET
HITPAY_API_KEY
HITPAY_SALT
INTERNAL_API_KEY
JWT_SECRET
PANCAKE_POS_API_KEY
RESEND_API_KEY
RESEND_FROM_EMAIL
SUPABASE_SECRET_KEY
SUPABASE_URL
UVS_STRESS_SANDBOX_PERMIT
```

`Production` requires the same names plus:

```text
UVS_PRODUCTION_ORGANIZATION_ID
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
```

`PANCAKE_POS_API_URL` is deliberately not a GitHub secret. It is the official
non-secret API origin declared in `wrangler.jsonc`. Do not duplicate it in
Vercel or GitHub secret stores.

The repository-level `SNYK_TOKEN` secret is optional for deployment but required
for the Snyk dependency scan. When it is absent, the Snyk workflow reports an
explicit not-configured result and does not claim that a scan ran. Configure the
token before treating Snyk coverage as part of the security evidence.

## Audit and repair workflow

Run the name-only audit from a checkout with a GitHub token that can read
environment metadata and secret names:

```bash
GITHUB_REPOSITORY=JustineDevs/UVS \
GITHUB_TOKEN="$(gh auth token)" \
node scripts/check-github-deployment-environments.mjs
```

The audit must pass before a deployment is considered synchronized. Populate
missing Production secrets manually in GitHub; never copy Preview credentials
into Production and never place secret values in this document, a workflow
log, Vercel client-visible variables, or Wrangler `vars`.

The deployment workflows fail closed on branch mismatches and missing runtime
credentials. A successful audit proves configuration **names and boundaries**;
the deployment health gate still must prove the deployed Worker commit,
database readiness, catalog readiness, and provider connectivity.
