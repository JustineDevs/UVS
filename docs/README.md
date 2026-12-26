# UVS documentation guide

## Fast local verification

The pre-commit hook runs `pnpm verify:changed` automatically; you can also run
it before committing. It detects affected surfaces and
runs only the smallest trustworthy checks: Worker changes run the affected
Worker tests when a matching test exists, and conservatively fall back to the
full Worker suite for shared or untested modules; Worker changes also run
typecheck, database changes run the migration boundary and database tests, and
route or validation changes run the Bruno API contract. Pass `--skip-api` only
when the local API server is unavailable; the route/schema rule in `AGENTS.md`
still requires `pnpm test:api` before the change is complete.

Changes under `scripts/` use the same rule: a script with a matching test runs
that test locally, while an untested or shared script conservatively runs the
full `pnpm test:stress-safety` gate.

This directory contains the operating documentation for Universal Music Store.

The browser-agent application map at `apps/web/public/application-map.json` is
generated during the web build from the current route and component sources. It
is intentionally ignored by Git because it is a deployment artifact, not a
source-of-truth file. Run `pnpm generate:application-map` when you need a local
copy outside a build.
Use the documents below as the current contract. Audit reports, product drafts,
and archived ADRs are evidence or history; they must not override the active
runtime configuration.

## Start here

| Need                                         | Document                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Repository overview and local setup          | [`../README.md`](../README.md)                                                         |
| Runtime boundaries and route ownership       | [`../ARCHITECTURE.md`](../ARCHITECTURE.md)                                             |
| Data ownership and allowed writes            | [`data-ownership.md`](data-ownership.md)                                               |
| Preview/production environment rules         | [`operations/preview-production-runbook.md`](operations/preview-production-runbook.md) |
| Cloudflare Worker deployment and credentials | [`runbooks/GUIDE.md`](runbooks/GUIDE.md)                                               |
| Vercel web deployment                        | [`runbooks/VERCEL.md`](runbooks/VERCEL.md)                                             |
| GitHub deployment environments                | [`runbooks/github-environment-sync.md`](runbooks/github-environment-sync.md)             |
| Secret rotation                              | [`runbooks/secrets-rotation.md`](runbooks/secrets-rotation.md)                         |
| CMS boundary and editor behavior             | [`architecture/cms-topology.md`](architecture/cms-topology.md)                         |
| Feature ownership map                        | [`architecture/feature-map.md`](architecture/feature-map.md)                           |
| Verification evidence and known gaps         | [`validation-truth-matrix.md`](validation-truth-matrix.md)                             |

## Environment contract

There are two runtime environments:

- `dev`: local development and Vercel Preview use the same non-production
  services. Only the browser origin changes between `http://localhost:3000`
  and `https://preview.uvmusicstore.shop`.
- `production`: the `main` branch and the public storefront use separate
  production services and credentials.

The active values are defined in [`wrangler.jsonc`](../wrangler.jsonc). Do not
copy values from an audit report into a deployment.

| Environment  | Worker                   | Organization     | Pancake shop | HitPay  |
| ------------ | ------------------------ | ---------------- | ------------ | ------- |
| `dev`        | `uvs-backend-preview`    | `uvs-preview`    | `1943092442` | Sandbox |
| `production` | `uvs-backend-production` | `uvs-production` | `430189493`  | Live    |

Worker credentials are server-only. Browser-visible variables may contain
public URLs or publishable keys only; they must never contain Pancake, HitPay,
Supabase service, CMS draft, JWT, or signing secrets.

## Documentation rules

1. Verify runtime claims against `wrangler.jsonc`, `.env.example`, package
   scripts, and the deployed health contract before documenting them.
2. Put current procedures in a runbook, not in an audit report.
3. Label historical evidence with its date and do not present it as current
   configuration.
4. Never commit secret values, customer data, payment data, or generated
   reports containing them.
5. Link to the canonical document instead of duplicating environment values.

## Historical and archived material

Files in `docs/archived/`, dated hardening reports, product drafts, and operator
notes preserve investigation history. They are useful for context and audit
trail, but current decisions must be recorded in the active documents listed
above.
