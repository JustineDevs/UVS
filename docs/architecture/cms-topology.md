# CMS topology and domain contract

This document is the canonical mapping between the UVS CMS, the Pancake POS
catalog, and the two storefront delivery modes. It describes the behavior that
the code must preserve; deployment-specific values belong in the environment
secret stores and Cloudflare/Vercel configuration.

## Runtime topology

```text
CMS draft/publish state
        │
        ├── signed preview session ──> Preview Storefront
        │                              dynamic SSR, no-store, noindex
        │
        └── signed publish webhook ──> Production Storefront
                                       published delivery, ISR/cache tags
                                                │
                                                └── public Worker delivery API
                                                    published CMS + catalog projection

Pancake POS catalog ──> Worker queue reconciliation ──> catalog projection
Pancake order create ──> order read projection ──> authenticated account orders
POS owner operation ──> Pancake arrange-shipment ──> courier partner (J&T)
```

### Preview

- `POST /api/cms/preview/session` authenticates staff or exchanges an encrypted
  cross-origin bootstrap ticket for a short-lived HttpOnly session cookie.
- `GET /api/cms/preview` is the authenticated Preview API. It accepts the
  session cookie, never a raw token, and returns draft page or blog data with
  `private, no-store`, `X-Robots-Tag: noindex, nofollow, noarchive`, and
  `Referrer-Policy: no-referrer`.
- `/preview/p/[slug]` and `/blog/preview` are dynamic routes. They read only
  draft state after validating the signed session and fail closed on an invalid
  or expired session.
- `CmsPreviewBootstrapBridge` uses exact-origin `postMessage` validation for
  isolated Preview deployments and never sends the draft token in plaintext.

### Production

- `/p/[slug]` and `/blog/[slug]` load published content only, use
  `generateStaticParams`, and revalidate through the ISR boundary.
- Public CMS and catalog reads go through the Worker delivery surface, which
  returns published/read-only data with cache headers. The storefront does not
  own inventory or pricing state.
- `POST /api/webhooks/cms` authenticates `content.publish`,
  `content.unpublish`, and `content.archive`, deduplicates events, and performs
  targeted path/tag invalidation.

## Domain entities

| Domain | Entity | System of record | Relationship |
| --- | --- | --- | --- |
| CMS | schema/component definition | registry and CMS schema | Defines valid content shape and editor controls. |
| CMS | content entry | CMS tables | Stores page/blog state, locale, status, and block data. |
| CMS | component/slice | entry `blocks` payload | References a registered visual block and its safe props. |
| CMS | asset | CMS/media storage | Referenced by entries; not duplicated into commerce. |
| CMS | workspace/organization | staff/CMS tenancy | Scopes entries, sessions, webhooks, and permissions. |
| Commerce | product/variation | Pancake POS | Source of truth for SKU, price, stock, and sellability. |
| Commerce | product ID/slug | CMS reference + catalog projection | Connects editorial blocks to transactional data. |
| Storefront | Preview Storefront | Next.js dynamic route | Editor-only draft rendering. |
| Storefront | Production Storefront | Next.js ISR/SSG route | Public published rendering. |
| Integration | shop binding | Worker database | Maps one organization to one enabled Pancake shop. |
| Integration | catalog projection | Worker database | Read-optimized published commerce view for the storefront. |
| Integration | order projection | Worker database | Customer-scoped read model keyed by the external Pancake order ID; never an order source of truth. |
| Fulfillment | courier handoff | Pancake POS | Owner selects/arranges the courier in POS; the Worker does not call J&T directly. |

## Lifecycle state machine

```text
draft ──publish──> published ──edit──> stale
  │                    │                 │
  └──archive───────────┴──unpublish──────┘

draft/stale  ── Preview API only ──> Preview Storefront
published   ── Delivery API       ──> Production Storefront
publish/unpublish/archive ──────────> webhook + targeted revalidation
```

The signed Preview session carries the organization, kind, slug, locale, and
expiry. The delivery API has no draft-token capability. A failed preview lookup
is a not-found/error outcome and cannot fall back to published content.

## Catalog relationship and reconciliation

The CMS stores layout and product references; it does not store inventory. The
Worker operations scheduler invokes `/internal/cron/pancake-catalog-reconcile`
through the protected GitHub workflow. That task enqueues eligible enabled shop
bindings with a bounded completion cooldown, and the queue consumer paginates
Pancake variations into the tenant-scoped projection. Public catalog endpoints
read only mapped, available projection rows.

The first production synchronization still requires the deployment owner to
configure the real production organization/shop binding and publish the product
in the connected Pancake shop. The checked-in production organization
placeholder is intentionally rejected by `pnpm backend:worker:config-preflight`.
The deployment workflow accepts the real tenant only through the protected
`UVS_PRODUCTION_ORGANIZATION_ID` production-environment secret and injects it
at deploy time; it is never committed to the repository.

Order creation writes to Pancake first, then records the returned external
order ID, customer identity, COD payment mode, line snapshot, totals, and
delivery address in `pancake_order_read_projection`. Authenticated account
history and detail reads use this projection for new orders and retain the
native order tables only as a compatibility fallback for older records.
Pancake webhook updates refresh the projected storefront/payment/fulfillment
state. The projection is not used for inventory, pricing, or order mutations.

Courier handoff remains POS-owned: after the order reaches the appropriate POS
state, an owner arranges shipment in Pancake and Pancake sends it to the
configured partner such as J&T. The storefront and CMS expose status and
customer guidance; they do not become a second courier control plane.

## Deployment gates

Repository checks prove the application contract, but cannot create external
infrastructure. Before editor onboarding, production operations must provide:

1. Separate Preview and Production deployment projects/domains with SSO/VPN or
   equivalent access control for Preview.
2. Independent Preview and Production CMS session/webhook secrets, with no
   draft credentials in browser-visible or production build variables.
3. CMS registrations for publish, unpublish, and archive webhooks pointing to
   the production revalidation route.
4. A real production organization ID stored as the protected
   `UVS_PRODUCTION_ORGANIZATION_ID` environment secret, plus an enabled Pancake
   shop binding.

The corresponding environment-name and browser-bundle checks are automated by
`check:cms-env-boundary` and `check:cms-build-boundary`.
