<div align="center">
  <img src="./public/UVS/UVS_logo_landscape.png" alt="Universal Music Store" width="640" />
</div>

# Universal Music Store

Universal Music Store is a Philippine music-commerce platform with a customer storefront and a staff admin console.

## What runs here

- `apps/web` contains the Next.js storefront, checkout, customer account pages, and admin/CMS UI.
- `workers/backend` contains the Cloudflare Worker API, webhooks, queue consumers, and protected operations.
- `packages/database` contains the Supabase/PostgreSQL migrations, seeds, and database helpers.
- `packages/*` contains shared validation, types, UI, platform-data, rate-limit, and email modules.

The commerce catalog, inventory, orders, and fulfillment data come from Pancake POS. Supabase is used for application data, CMS data, authentication, and access control. Local development and Vercel Preview are the same `dev` environment; only the public web origin changes. Production uses a separate Supabase project, Cloudflare Worker, Pancake shop, and HitPay account.

## Stack

| Area         | Technology                                       |
| ------------ | ------------------------------------------------ |
| Web          | Next.js 16 App Router, React, Tailwind CSS       |
| API and jobs | Cloudflare Workers, Hyperdrive, Queues, Wrangler |
| Database     | PostgreSQL through Supabase                      |
| Payments     | Cash on delivery and HitPay online payments      |
| Fulfillment  | Pancake POS integration                          |
| Monorepo     | pnpm workspaces and Turborepo                    |

## Local development

Requirements: Node.js 22 or newer (below 25), pnpm 10, and access to the local environment values.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

The normal development command starts both services:

- Storefront and admin: `http://localhost:3000`
- Backend Worker: `http://127.0.0.1:8787`

Put local credentials in the root `.env.local`. Keep production values in the deployment platform or the root `.env.production`; never commit secrets. Google Maps and Places are disabled by default. Set `NEXT_PUBLIC_GOOGLE_MAPS_ENABLED=true` only when the browser-restricted key and map ID are ready; otherwise the manual Philippine address form is used.

Useful commands:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm db:migrate
pnpm db:migrate:worker
```

## Environments

| Environment             | Web                                                     | Worker                   | Database                                                                                     |
| ----------------------- | ------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------- |
| Local / Preview (`dev`) | `localhost:3000` or `https://preview.uvmusicstore.shop` | `uvs-backend-preview`    | UVS-preview Supabase project, org `uvs-preview`, Pancake shop `1943092442`, HitPay sandbox   |
| Production              | `https://uvmusicstore.shop`                             | `uvs-backend-production` | UVS-production Supabase project, org `uvs-production`, Pancake shop `430189493`, HitPay live |

Cloudflare configuration is in [wrangler.jsonc](wrangler.jsonc). Environment
setup and credentials are documented in [.env.example](.env.example), the
[documentation index](docs/README.md), and [the setup guide](docs/runbooks/GUIDE.md).

Local and Preview must use the same non-production values. Local `.env.local` may override only the browser-facing URL to `http://localhost:3000`; it must keep the `dev` Worker, preview database/org, preview Pancake shop, and HitPay sandbox. Do not make Preview inherit production secrets.

Public CMS content may be promoted one way from production to `dev` with `pnpm cms:content:promote`. The command is dry-run by default and copies only published public content and public media metadata. It never copies customers, addresses, orders, payments, inventory quantities, POS transactions, credentials, webhooks, sessions, or private CMS records.

## Branching and pull requests

The repository uses a two-stage promotion flow:

```text
feature branch → dev → main
```

- Create a short-lived feature or fix branch from `dev`.
- Open pull requests from that branch into `dev`.
- After `dev` is verified, open one promotion pull request from `dev` into `main`.
- Direct pushes to `main` are not allowed.
- Pull requests from feature branches directly to `main` are not allowed.
- Do not bypass required checks or branch protection.

Repository settings must protect both `dev` and `main`. On `main`, require pull requests, require the `branch-policy` check, require the relevant CI checks, and disable force pushes and branch deletion. The workflow at [.github/workflows/branch-policy.yml](.github/workflows/branch-policy.yml) rejects any `main` pull request that is not opened from `dev`.

## Documentation

- [AGENTS.md](AGENTS.md) — mandatory repository, security, environment, and branching rules
- [ARCHITECTURE.md](ARCHITECTURE.md) — current application and deployment architecture
- [DESIGN.md](DESIGN.md) — current visual and interaction contract
- [SECURITY.md](SECURITY.md) — vulnerability reporting and security controls
- [docs/README.md](docs/README.md) — documentation index and source-of-truth rules
- [docs/runbooks/GUIDE.md](docs/runbooks/GUIDE.md) — provider and credential setup
- [docs/runbooks/VERCEL.md](docs/runbooks/VERCEL.md) — storefront deployment notes
- [docs/spec.md](docs/spec.md) — product scope and requirements
- [docs/validation-truth-matrix.md](docs/validation-truth-matrix.md) — verification and audit checks
- [docs/privacy-terms.md](docs/privacy-terms.md) — privacy, compliance, and terms

## License

Copyright (c) 2026 @JustineDevs. All rights reserved. Proprietary and confidential.
