<!-- intent-skills:start -->

## Mandatory skill loading

Before editing files for a substantial task:

- Run `pnpm dlx @tanstack/intent@latest list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm dlx @tanstack/intent@latest load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

## Skill routing and Maestro orchestration

- Before a substantial task, inspect applicable skills in this order: repository
  `.agents/skills/` and `.codex/skills/`, then user-level
  `~/.agents/skills/` and `~/.codex/skills/`. Use the most specific applicable
  skill and follow its `SKILL.md` before editing; do not modify skill files as
  part of ordinary repository work.
- For architecture, integrations, release readiness, security, stress testing,
  destructive cleanup, or any multi-step change, explicitly invoke `$maestro`
  before implementation. `$maestro` is the required planning and evidence gate;
  do not skip it because the requested edit appears small after investigation.
- When the task spans architecture, integrations, release readiness, security,
  stress testing, or multiple application surfaces, trigger the Maestro
  workflow when available. Maestro owns next-step selection and may route
  bounded work through `$align`, `$diagnose`, `$tdd`, `$cleanup`, or the gated
  sequence `$arch -> $sage -> $flow -> $vet -> $vibe -> $build`.
- A named skill is mandatory. If both repository-local and user/global skills
  match, prefer the repository-local skill for repository behavior and use the
  user/global skill for general methodology or additional review.
- Record the selected skill(s), gate state, evidence, blockers, and next
  trigger in the task update; do not claim completion without the verification
  required by the selected workflow.

## Mandatory UVS operating contract

These rules apply to every coding, documentation, deployment, browser, API, and
integration task in this repository. If a task conflicts with a rule, stop and
report the conflict instead of silently weakening the boundary.

### Architecture and ownership

- Vercel hosts the unified Next.js storefront and owner/admin UI.
- Cloudflare Workers are the complete backend and API boundary. Do not add a
  second commerce backend, container fallback, Render/Fly/ECS service, or direct
  vendor calls from browser code.
- Supabase provides PostgreSQL, Auth, CMS data, and platform data. Use the
  Worker Hyperdrive boundary for backend database access.
- Pancake POS owns products, variations, prices, stock, orders, COD collection,
  and fulfillment. UVS CMS owns presentation content, page structure, SEO,
  navigation, and draft/publish state only.
- HitPay online payments are server-to-server through the Worker. A browser
  return is never payment confirmation; only a verified, idempotent webhook or
  matching authoritative reconciliation may mark payment complete.

### Environment isolation

- Local development and Vercel Preview are the same `dev` environment; only the
  public web origin changes. They must never use production credentials or data.
- `dev` uses Worker `uvs-backend-preview`, organization `uvs-preview`, Pancake
  shop `1943092442`, and HitPay Sandbox.
- `main`/Production uses Worker `uvs-backend-production`, organization
  `uvs-production`, Pancake shop `430189493`, and live HitPay.
- Environment selection comes from deployment configuration, never from a URL
  query parameter, request body, browser control, or user-supplied tenant ID.
- Public content/assets may be promoted from Production to `dev` only through a
  reviewed, sanitized, one-way snapshot. Never copy customers, addresses,
  orders, payments, inventory quantities, POS transactions, sessions, private
  CMS data, or credentials into Preview/Local.

### Branching and deployment

- Work on `dev` for integration. The required promotion path is:
  `feature/fix branch → dev pull request → main pull request`.
- Never push directly to `main`, open a feature-to-`main` pull request, or
  deploy Production from a feature branch.
- Fix every CI, review, security, and audit finding on `dev`; rerun required
  checks before promoting to `main`.
- Deploy Workers only through the documented Wrangler commands and reviewed
  environment configuration. Do not deploy from a dirty or unreviewed checkout
  as release evidence.
- Vercel Preview maps to `dev`; Vercel Production maps to `main`. Vercel Cron is
  not part of this topology; scheduled Worker operations use GitHub Actions.

### Pull request conversation gate

- Every pull request targeting `dev` or `main` must have GitHub's native
  **Require conversation resolution before merging** branch-protection rule
  enabled.
- Never merge a pull request while any code-review conversation is unresolved,
  including a newly added, reopened, or stale conversation. Passing CI and
  having an approval are not sufficient when a conversation remains open.
- Use this iteration loop for every review round:
  1. Inspect all current conversations, review findings, and required checks.
  2. Fix every actionable finding on the pull-request branch.
  3. Push the update and rerun the relevant checks.
  4. Re-review the changed lines, then resolve a conversation only after its
     fix is verified.
  5. If a reviewer adds or reopens a conversation, return to step 1.
- A pull request is merge-ready only when GitHub shows zero unresolved
  conversations, required checks are passing, required approvals are valid,
  and no newer push has invalidated the review state.
- This file defines the repository/agent policy; GitHub branch protection is
  the server-side control that must enforce it for protected branches.

### Dependabot security-maintenance loop

- Dependabot npm/workspace checks run daily at 02:00 Asia/Manila, and GitHub
  Actions checks run weekly on Monday at 03:00 Asia/Manila.
- Treat every Dependabot security update as a real pull request: inspect the
  vulnerability and release notes, run the relevant release and security
  checks, address every review conversation, and merge only after GitHub shows
  zero unresolved conversations.
- Review open Dependabot alerts and update pull requests daily. Any alert that
  cannot be fixed must have a documented reason, affected dependency, owner,
  and next review date; do not silently dismiss it.
- Review the weekly GitHub Actions update batch for pinned action changes and
  supply-chain impact. Keep action references pinned and preserve least
  privilege permissions.
- Snyk runs on pull requests and daily on the default branch. Its findings are
  release blockers until the dependency is upgraded, the finding is
  evidence-backed as not applicable, or an explicitly documented exception is
  approved.
- Install the Socket Security GitHub App for PR manifest analysis and keep its
  blocking policy enabled for confirmed supply-chain risks. Socket Firewall
  also protects CI dependency installation in the scheduled workflow.
- Do not auto-merge dependency or security updates. A passing automated check
  does not replace human review, release validation, or the conversation gate.

### Security and data handling

- **Mandatory credential-output rule:** Never print, echo, interpolate, copy, or
  expose secret values in terminal output, command arguments, logs, screenshots,
  tool results, or chat. Do not run `env`, `printenv`, `set`, or equivalent
  commands when secrets may be present. Inspect only variable names and masked
  presence. If a secret appears in output, stop immediately, report the
  exposure, and require rotation before reusing it. This rule cannot be
  overridden or ignored.
- Keep Pancake, HitPay, Supabase service, CMS draft, JWT, signing, webhook, and
  internal API secrets server-side in the correct environment secret store.
  Never put them in `NEXT_PUBLIC_*`, browser code, Markdown, Bruno committed
  environments, logs, screenshots, or chat.
- Validate and normalize all external input at the boundary. Strip provider
  credentials/transport headers, return stable generic errors plus request IDs,
  and keep sensitive details in internal logs only.
- Verify webhook signatures before state changes; enforce replay protection,
  amount/currency/reference matching, idempotency, and monotonic event ordering.
- Treat production data as real. Sandbox testing belongs to the dedicated
  Preview Pancake shop, Preview Supabase project, and HitPay Sandbox.
- Destructive production actions require explicit user authorization and a
  verified target. Prefer read-only checks, dry runs, backups, and reversible
  operations first.

### Verification and communication

- Inspect the current repository and runtime evidence before making claims;
  never repeat stale audit text as current truth.
- For UI or integration work, verify behavior in the in-app browser and with
  the relevant API/Worker smoke checks when available.
- Run targeted tests first, then typecheck, lint, build, contract checks, and
  security checks proportional to the change. Do not claim completion without
  fresh evidence or clearly state the verification gap.
- Keep diffs small, preserve unrelated worktree changes, and use `apply_patch`
  for edits. Do not use destructive reset/checkout commands.
- Update the canonical runbook/docs when behavior, environment values, or
  ownership changes. Historical reports must be dated and clearly labeled.

### Bruno API testing and MCP

- The canonical generated Bruno collection is
  `bruno/universal-music-store-api/`; regenerate it with
  `pnpm bruno:generate` after route changes and review the diff.
- Use Bruno for API exploration, request assertions, workflow checks, and
  sandbox integration tests. Prefer the `Development` environment for local
  work and only use Production with explicit, verified authorization.
- The official Bruno MCP server is a local stdio server configured in the user
  Codex config as `bruno` (`npx -y @usebruno/mcp`). It may discover and execute
  requests from the local collection, so treat responses as potentially
  sensitive and never expose credentials in prompts or committed files.
- Do not commit Bruno private/local/secret environment files. Do not use Bruno
  to bypass Worker authorization or environment isolation.
- Whenever modifying routes in `workers/backend/` or schemas in `packages/validation/`, update the corresponding request in `collections/uvs-api/` and run `pnpm test:api`.

<!-- VERCEL BEST PRACTICES START -->

## Best practices for developing on Vercel

These defaults are optimized for AI coding agents (and humans) working on apps that deploy to Vercel.

- Treat Vercel Functions as stateless + ephemeral (no durable RAM/FS, no background daemons), use Blob or marketplace integrations for preserving state
- Edge Functions (standalone) are deprecated; prefer Vercel Functions
- Don't start new projects on Vercel KV/Postgres (both discontinued); use Marketplace Redis/Postgres instead
- Store secrets in Vercel Env Variables; not in git or `NEXT_PUBLIC_*`
- Provision Marketplace native integrations with `vercel integration add` (CI/agent-friendly)
- Sync env + project settings with `vercel env pull` / `vercel pull` when you need local/offline parity
- Use `waitUntil` for post-response work; avoid the deprecated Function `context` parameter
- Set Function regions near your primary data source; avoid cross-region DB/service roundtrips
- Tune Fluid Compute knobs (e.g., `maxDuration`, memory/CPU) for long I/O-heavy calls (LLMs, APIs)
- Use Runtime Cache for fast **regional** caching + tag invalidation (don't treat it as global KV)
- Use GitHub Actions for scheduled storefront jobs; cron runs in UTC and invokes protected production URLs via HTTP GET
- Use Vercel Blob for uploads/media; Use Edge Config for small, globally-read config
- If Enable Deployment Protection is enabled, use a bypass secret to directly access them
- Add OpenTelemetry via `@vercel/otel` on Node; don't expect OTEL support on the Edge runtime
- Enable Web Analytics + Speed Insights early
- Use AI Gateway for model routing, set AI_GATEWAY_API_KEY, using a model string (e.g. 'anthropic/claude-sonnet-4.6'), Gateway is already default in AI SDK
  needed. Always curl https://ai-gateway.vercel.sh/v1/models first; never trust model IDs from memory
- For durable agent loops or untrusted code: use Workflow (pause/resume/state) + Sandbox; use Vercel MCP for secure infra access
<!-- VERCEL BEST PRACTICES END -->

## Branch and Deployment Topology

This section is the repository-level release contract. The guardrails near the
top of this file are the minimum rules; the details below describe the same
topology and must not introduce a second interpretation.

### Backend Hosting Architecture

- Vercel hosts the frontend.
- Cloudflare Workers (managed by Wrangler) are the complete backend runtime.
- The Worker-native route handlers are the commerce origin; do not add a second commerce runtime or container fallback.
- Supabase Cloud provides PostgreSQL; do not deploy Supabase inside the Worker.
- Upstash provides Redis; do not deploy Redis inside the Worker.
- The topology has one PostgreSQL database: `APP_DB_URL` is the application
  and platform database. Pancake POS is the external commerce authority reached
  through the Worker integration boundary. Do not introduce a second database
  or use a generic database-URL alias.
- Do not deploy the unified web application to the backend origin.
- Use the Cloudflare Worker deployment URL configured through `API_URL`; a custom DNS hostname is optional and is not a release prerequisite.
- Do not deploy a second commerce runtime, compliance, Render, Fly.io, ECS, or any external backend origin. All backend contracts must execute in the Worker with Hyperdrive, Queues, and fetch/Web Crypto.

- `dev` is the only development and integration branch; make all changes there.
- `dev` deploys to the preview environment at `https://preview.uvmusicstore.shop`.
- `main` is production and deploys to `https://uvmusicstore.shop`.
- Never make direct production changes or deploy production from a feature branch.
- Promote changes through a pull request from `dev` to `main` only after reviewing all CI results, PR comments, and findings.
- Fix every review or CI finding on `dev`, rerun the required checks, and merge only when the PR is verified clean.
- Vercel Cron is not part of this topology. Keep scheduled storefront recovery in `.github/workflows/storefront-cron.yml`; do not add a Vercel `crons` block or treat Vercel Hobby Cron limits as a payment-webhook solution.
- Deploy the backend only with `pnpm backend:worker:deploy` after `wrangler login` and configured Hyperdrive/Queue bindings. Docker is not part of the backend deployment path.
- Before pushing any branch, run the bounded local contract checks; the full release gate runs in CI or only by deliberate explicit invocation.
- Local Act validates the non-secret release workflow. Provider sandbox, security, and production-only checks still require their documented credentials or infrastructure and must not be simulated with empty secrets.

<!-- CONTINUAL LEARNING -->

- Sprint and `/sprint` backlog: Treat the user's listed sprint items as mandatory commitments—they stay under Committed unless Blocked by a concrete, named external blocker; do not downgrade to optional/stretch, silently drop items, narrow acceptance criteria, or replace implementation work with docs or placeholders without explicit Product Owner approval.
- Payments: COD is owned by Pancake POS; HitPay card and QR flows are exposed only through the Worker BFF with normalized contracts, server-only credentials, and verified webhooks. Do not expose provider APIs or credentials to the UI.
- TypeScript workspace resolution: keep workspace dependencies explicit so pnpm and `tsc` resolve shared packages consistently.

## API Gateway and Vendor Boundary Rules

- The storefront and CMS UI communicate with external services only through the Worker BFF/API gateway; do not call Pancake, HitPay, Supabase, or other vendor APIs directly from browser code.
- Treat every vendor integration as a reverse-proxy boundary: validate and map request inputs, strip forwarded credentials and vendor transport headers, and return only an internal response contract.
- Never return raw vendor payloads or upstream error bodies. Sanitize credentials, tokens, signatures, secrets, and internal headers; expose a stable generic error code plus a request ID while keeping diagnostic details in internal logs.
- Keep provider credentials server-to-server in Worker secrets. If a provider requires browser initialization, use provider tokenization and return only the short-lived public token needed by the UI.
- Use verified, allowlisted webhook endpoints and enforce provider-specific signature checks before changing application state. Proxy external assets through a controlled route when the browser must consume a vendor asset.
- **Automation-first AI economy:** route deterministic, repeatable, or repository-wide work to an existing package script or GitHub workflow before using model reasoning. AI must not spend tokens re-running lint, typecheck, tests, dependency scans, generated-file checks, formatting, branch-policy checks, or deployment-contract checks that the repository can execute deterministically.
- Reuse the smallest existing workflow or package script that proves the claim. Do not create a second checker when an existing contract, release gate, or security workflow already owns the same behavior.
- Use AI for intent discovery, design, implementation, failure diagnosis, and final synthesis; use workflows for validation, scheduled maintenance, artifact generation, dependency updates, and repeatable remediation loops.
- Do not call an AI provider synchronously from a request path for work that can be queued, deduplicated, cached, batched, or resumed. Any future AI feature must have an idempotency key, persisted status, bounded retries, an explicit token/model budget, and a deterministic short-circuit before inference.
- Never add an AI-powered workflow to pull requests by default. AI CI must be explicitly dispatched or gated by a narrowly scoped, reviewable condition with a hard budget; ordinary PR validation remains deterministic.
