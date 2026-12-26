# Executive production audit

> **Document status — historical evidence.** This report records an audit pass
> and is not the active deployment contract. Use [`../README.md`](../README.md)
> and [`../operations/preview-production-runbook.md`](../operations/preview-production-runbook.md)
> for current environment values. Claims below retain their original evidence
> context unless explicitly marked as current.

Audit scope: the current UVS custom CMS/page-builder, Next.js storefront, Worker API, Supabase CMS tables, and Pancake POS catalog path, compared with the requested Preview/Production topology and the upstream `focusreactive/cms-kit` reference.

The system already has a useful foundation: draft/published CMS rows, preview-token lookups scoped to the organization, published-only Worker reads, a real-time postMessage builder bridge, Next cache tags, CMS mutation idempotency, and a Pancake projection/reconciliation pipeline. This report should not be used to infer deployment state; the active Worker topology is defined in `wrangler.jsonc`.

The upstream reference is a Next.js 15 boilerplate with pluggable CMS adapters, component/controller separation, publishing workflows/history, real-time editing, and caching. Its README describes those capabilities but also places a Storyblok preview token in a `NEXT_PUBLIC_*` variable; that is a pattern to treat cautiously, not a security guarantee.

The builder modernization is implemented with the repository's existing
registry-backed React editor rather than introducing a second persistence
model. Curated blocks are now the default palette, while low-level source
primitives remain an explicit advanced surface. The decision and extension
rules are recorded in `docs/architecture/visual-builder.md`.

## Upstream comparison: `focusreactive/cms-kit`

The upstream repository was interrogated against the current implementation on
2026-12-08. Its README describes a Next.js 15 boilerplate with pluggable
Sanity/Storyblok/Directus adapters, generated CMS-specific types and controller
components, page/section/base-component composition, publishing history,
real-time editing, caching, and one-command vendor/Vercel provisioning. See
[the upstream repository](https://github.com/focusreactive/cms-kit).

| Upstream capability | UVS status | Decision |
| --- | --- | --- |
| Pluggable multi-CMS adapters | Not implemented | Intentional: UVS has one authoritative Webcake/Pancake integration; adding CMS adapters would duplicate the source-of-truth boundary. |
| Generated vendor-specific controller types | Partially equivalent | UVS uses the typed canonical component registry and validated CMS DTOs; vendor schema generation is not needed for the fixed Webcake schema. |
| Page/section/base component hierarchy | Implemented | `CMS_COMPONENT_DEFINITIONS`, slots, variants, safe styles, and the visual builder provide this hierarchy. |
| Publishing history and workflows | Implemented | CMS status/version data, staff mutation paths, signed webhooks, durable deduplication, and targeted invalidation cover the lifecycle. |
| Real-time editor updates | Implemented | The exact-origin `postMessage` bridge drives isolated live preview without exposing draft tokens. |
| Caching and instant publishing | Implemented | Public delivery uses Worker/CDN cache plus ISR; signed CMS events invalidate affected paths/tags. |
| One-command vendor/Vercel provisioning | Not implemented | Intentional external operations boundary; Preview/Production project creation, domains, SSO/VPN, secret stores, and webhook registration require deployment-owner access. |

The upstream README documents a `NEXT_PUBLIC_STORYBLOK_TOKEN` preview-token
pattern. UVS intentionally rejects that pattern: preview credentials remain
server-only and are exchanged for short-lived signed sessions.

# Newly discovered issues

## P1 — Preview mode was publicly reachable and had no explicit response policy

Evidence: `GET /?adminPreview=1` returned `200` and the response did not carry a preview-specific `X-Robots-Tag` or private cache contract. The public page switched into selection/preview mode from a query flag alone.

Impact: preview URLs can be indexed or cached as editor-facing content, and the mode flag is not an authentication boundary.

Fix: all CMS preview query/API routes now receive `private, no-store`, `X-Robots-Tag: noindex, nofollow, noarchive`, and `Referrer-Policy: no-referrer` through `cms-preview-policy.ts` and storefront middleware.

## P1 — Invalid draft links failed open to published content

Evidence: `/p/[slug]` loaded preview content when `preview` was present, then silently loaded the public page when the preview lookup returned null.

Impact: an expired, mistyped, or revoked preview link could show an editor a different published document while the UI still presented preview mode. This violates draft-state isolation and makes failed preview access indistinguishable from success.

Fix: preview and public loads are now mutually exclusive. A supplied preview token must resolve to the draft row; otherwise the route is not found.

## P1 — Live preview accepted messages without an established parent origin

Evidence: the homepage bridge accepted messages whenever `document.referrer` was absent because it only checked the event origin when a parent origin was known.

Impact: a window embedding `?adminPreview=1` could inject arbitrary draft blocks into the live preview. This was UI spoofing rather than a database disclosure, but it violated the requested editor-only trust boundary.

Fix: the bridge now fails closed unless it has a referrer-derived parent origin and the message origin matches it.

## P1 — Catalog timeout was rendered as an empty catalog

Evidence: the home page deadline fallback returned `{ kind: "ok", products: [] }` after a slow Worker/Pancake request.

Impact: the storefront could report “no products” when the source was merely slow or unavailable, matching the previously observed false-empty catalog state.

Fix: timeout now returns `service_error`; only a successful catalog response may be represented as a successful result.

## P1 — Full isolated preview deployment is still external

Current state: page and homepage previews use a short-lived, HttpOnly signed session issued only by the authenticated CMS admin surface. The dynamic preview routes are separated at `/preview/p/[slug]` and `/?adminPreview=1`; the public `/p/[slug]` route is published-only and has an explicit 60-second ISR boundary. When Preview is hosted on another origin, the editor sends the signed bootstrap only through an origin-checked `postMessage`; the Preview Storefront exchanges it for its own cookie before rendering draft content.

Risk: the repository cannot create the separate Preview deployment, SSO/VPN boundary, or production/preview domain split. Those controls remain required before external editor onboarding.

## P1 — CMS publish events require deployment registration

Current state: `/api/webhooks/cms` now authenticates signed `content.publish`, `content.unpublish`, and `content.archive` events, deduplicates them in `cms_revalidation_events`, maps affected slugs/paths, and revalidates CMS tags and paths.

Risk: the CMS provider still must be configured to call this route with `CMS_WEBHOOK_SECRET`; that external registration is not verifiable from this repository.

## P2 — Production path is explicit for native CMS pages and blog posts

Current state: `/p/[slug]` and `/blog/[slug]` use `generateStaticParams` from the published CMS sitemap projection plus `revalidate = 60`; preview rendering is isolated under `/preview/p/[slug]` and `/blog/preview`, both dynamic/no-store. Webhook payloads identify blog/post entries and invalidate `/blog/{slug}` rather than the page namespace.

Risk: newly published paths are covered by the webhook and ISR fallback, but a deployment build with an unavailable CMS source will generate no additional static CMS paths until runtime fallback handles them.

## P2 — Environment separation is now checked locally but still needs deployment enforcement

Current state: preview session and webhook secrets are server-only variables documented in `.env.example` and `docs/operations/preview.env.example`; `CMS_PREVIEW_ORIGINS` now drives the preview CSP and `check:cms-env-boundary` rejects browser-visible preview/secrets and draft credentials in `.env.production`. Secret values remain in ignored local environment files, and deployment rotation must happen outside the repository.

Risk: a future `NEXT_PUBLIC_*` addition can accidentally ship a draft token or a preview origin into the production bundle.

# Fixed in this pass

- Added a shared CMS preview policy for no-store, noindex, noarchive, and no-referrer behavior.
- Applied that policy to preview query routes and the `/api/cms/preview` response.
- Made invalid generic CMS preview links fail closed instead of falling back to published content.
- Made the homepage live-preview bridge reject messages without a known parent origin.
- Changed the home catalog timeout from a false successful empty result to an explicit service error.
- Added an authenticated, short-lived signed CMS preview session cookie and a separate dynamic `/preview/p/[slug]` route.
- Removed raw preview-token URLs from editor iframes and strip legacy `?preview=` values before they can be reflected by Next responses.
- Separated the public CMS page route into published-only ISR/SSG behavior.
- Added a signed CMS webhook endpoint with durable deduplication and targeted cache invalidation.
- Added focused regression tests for preview policy behavior.
- Made the visual builder lead with typed, registry-backed blocks instead of
  low-level source primitives.
- Added visible `focus-visible` treatment to builder inputs and code editors,
  and removed placeholder image/link defaults from the source-backed palette.
- Installed the requested `21st@21st-dev` Codex plugin and recorded the
  project-aware visual decision in `.21st/design.json`.
- Added a CMS environment-boundary contract and a safe Preview env template.
- Removed the redundant cart-recovery HMAC environment name; cart recovery now uses the single `CART_BIND_SECRET` contract.
- Removed the unused read-replica URL environment contract; public reads fall back to the primary Hyperdrive until an optional read-replica binding is intentionally provisioned.

# Blocked outside repo

- Rotate any credentials that have ever been pasted into local/deployment environment stores; source-file cleanup cannot erase Vercel, Cloudflare, Supabase, Pancake, or shell-history copies.
- Configure separate Preview and Production deployment projects/domains, access control/VPN/SSO, and distinct CMS tokens.
- Register CMS publish/unpublish/archive webhooks and configure their secret in the deployment platform.
- Set `CMS_PREVIEW_SESSION_SECRET` and `CMS_WEBHOOK_SECRET` independently in Preview/Production secret stores; neither may be public.
- Configure any additional Pancake shop bindings/product publication required by the business; the application reconciles only what each configured Pancake API returns. The protected operations workflow enqueues eligible bindings for paginated reconciliation and the queue consumer applies the projection. The verified baseline is now one isolated binding per database: Preview uses organization `uvs-preview` and shop `1943092442`; Production uses organization `uvs-production` and shop `430189493`. Both environments have completed the initial 10-product/10-variation reconciliation. Additional content publication remains an operational CMS task, not a missing database migration.

# Duplicates consolidated

Preview response semantics now have one policy module instead of route-local header variants. Public CMS reads remain separate from draft reads, and the product timeout no longer creates a second “empty success” interpretation of a catalog failure.

# Logic corrected

The state machine is now: `authenticated staff session -> signed preview cookie -> preview lookup only -> not found on failure`; `no signed preview cookie -> published lookup only`. Raw preview tokens in public URLs are ignored. Catalog state is `ok` only for a completed Worker response.

# Test coverage added

- `apps/web/src/lib/cms-preview-policy.test.ts`: preview detection and security headers.
- `apps/web/src/lib/cms-preview-session.test.ts`: signed, scoped, expiring preview sessions plus encrypted bootstrap tickets that do not expose the draft token as plaintext.
- `apps/web/src/lib/cms-webhook-policy.test.ts`: CMS event validation, path mapping, and HMAC verification.
- `pnpm check:cms-env-boundary`: env-name boundary check; it never prints secret values.
- `pnpm check:cms-build-boundary`: scans the production browser assets for actual server-only credential values.
- Existing preview URL/frame tests continue to pass.
- Typecheck, targeted ESLint, and the production build pass; the build emits `/p/[slug]` as SSG with a one-minute revalidation window and `/preview/p/[slug]` as dynamic.

# Breaking change review

Invalid preview links no longer render the published page. This is intentional and required for draft isolation. The builder uses its editor bridge in both same-origin and isolated deployments; cross-origin Preview deployments must provide a referrer/origin that the bridge can validate and must share the preview-session signing secret with the CMS preview runtime.

# Remaining risks

## Live catalog verification gate

The deployed Preview Worker is connected to its Hyperdrive/Supabase project:
`/healthz` and `/readyz` return 200, and readiness reports both `app` and
`app-read` through the primary binding fallback. Its read-only catalog request
uses the independently onboarded `uvs-preview` organization and Pancake shop
`1943092442`; Production uses the separate `uvs-production` organization and
database.

The protected operations workflow now invokes
`/internal/cron/pancake-catalog-reconcile` every minute. That task enqueues each
eligible enabled shop binding, and the existing queue consumer performs the
paginated import and projection update. Preview is bound to organization
`uvs-preview` and shop `1943092442`; Production is bound to
`uvs-production` and shop `430189493`, and each isolated database has completed the initial
10-product/10-variation reconciliation.

The empty home state now names the live catalog/projection boundary instead of
claiming that the CMS home grid is empty. The public catalog endpoint reports
the missing binding explicitly rather than misreporting an unreconciled
projection as a legitimate empty catalog. A completed reconciliation with no
published rows still returns an empty catalog normally.

The Worker deployment preflight rejects production organization values that look
like test, local, or development tenants or unresolved placeholders. The
production configuration uses the verified `uvs-production` organization.

The largest remaining risks are deployment control and external CMS onboarding.
The stable domain now redirects to the canonical Vercel host and serves the UVS
storefront; the canonical storefront and `/api/health`/`/api/health/sop` routes
were verified by a read-only smoke check. The signed preview session and webhook
adapter are implemented, but their Preview/Production domains, SSO/VPN
boundary, secret stores, and CMS provider registration still need external
configuration.

# Final ship verdict

Conditionally ready for the requested application topology. Not ready for external editor onboarding until the separate Preview deployment controls, secret stores, and CMS webhook registration are configured and verified.

Reference: [focusreactive/cms-kit](https://github.com/focusreactive/cms-kit)
