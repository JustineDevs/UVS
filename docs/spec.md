---
title: Universal Music Store
description: A composable commerce system for music retail across storefront, POS, and fulfillment.
author: @Justinedevs
website-to: https://uvmusicstore.shop
status: Historical draft — superseded by the consolidated `apps/web` + Worker topology
type: Informational
created: 2026-03-20
requires tech stack:
 - Next.js App Router (`apps/web`)
 - Pancake POS API and webhooks (live catalog/order/fulfillment authority)
 - Worker backend (`workers/backend`)
 - Supabase Postgres (auth, platform data, and read projections)
 - Turborepo + pnpm
 - Tailwind CSS + shadcn/ui
 - Supabase Auth SSR with Google OAuth
 - Cash-on-delivery order handling and POS reconciliation
 - J&T handoff through Pancake POS
---

## Abstract

This document is retained as a historical architecture draft, but the current sections below describe the consolidated `apps/web` application, `workers/backend`, Pancake POS, Webcake CMS, and shared packages. Older standalone commerce/service notes are not current runtime evidence.

### Implementation status (do not over-read this document)

- **Pancake commerce boundary**: implemented through the Worker integration and read projection.
- **Supabase payment ledger** (`payment_attempts`, webhooks table): implemented; bridges hosted pay and recovery paths.
- **Server-owned COD completion**: implemented through the Worker Pancake order route; the browser never claims payment completion.
- **Strict stock / inventory rules**: see `docs/data-ownership.md` and code; not every paragraph in this file is a hard runtime guarantee unless verified in code and tests.


## Specification

### 1. System Scope

The platform SHALL provide two application environments:

1. A public customer storefront for product discovery, checkout, and account order access.
2. An internal owner environment for CMS presentation, analytics, POS visibility, and operational links.

The platform SHALL maintain **one operational source of truth for live commerce** in **Pancake POS** for products, prices, stock, orders, payment collection, and fulfillment. The Worker stores a customer-scoped read projection in Supabase; Webcake CMS owns presentation metadata and must not rewrite Pancake operational state.

### 2. Technology Stack

The implementation SHALL use the following stack:

- Frontend applications: Next.js App Router (`apps/web`, `apps/web`)
- Commerce boundary: **Pancake POS** through `workers/backend/src/pancake-order.ts`, catalog sync, and webhooks
- Platform database: **Supabase PostgreSQL** for auth, CMS metadata, audit records, and `pancake_order_read_projection`
- Monorepo orchestration: Turborepo with pnpm workspaces
- UI layer: Tailwind CSS with shadcn/ui
- Authentication: Supabase Auth SSR with Google provider (staff and customer; admin UI protected by middleware on `/admin/*`)
- Payments: cash on delivery through Pancake POS plus environment-gated HitPay hosted payments for card and QR Ph/Instapay; the Worker owns request idempotency and verified webhook reconciliation
- Fulfillment: owner confirms, packs, and sends to J&T inside Pancake POS; the storefront only reads the resulting projection

Shared types, validation logic, UI primitives, and **clients** (`packages/sdk`, `packages/types`) SHOULD be placed in reusable monorepo packages and consumed by all apps.

### 3. Monorepo Structure

The repository SHALL be organized into application and package boundaries.

#### 3.1 Applications

- `apps/web` for the public storefront, authenticated account order views, and owner-facing CMS
- `workers/backend` for Pancake order creation, projection writes, webhook processing, and idempotency
- Webcake CMS metadata is presentation/read-context only; owners do not use it to mutate catalog or fulfillment truth

#### 3.2 Shared Packages

- `packages/types` for shared domain types (Product, variants, images)
- `packages/validation` for shared Zod schemas (shop query params, order status, roles); storefront `/shop` uses these for URL/query validation
- `packages/rate-limits` for env-driven route limits
- `packages/database` for platform schema, compliance queries, OAuth user upsert, and migration tooling
- `packages/config` for TypeScript, linting, and styling configuration
- `packages/sdk` for integration URLs, key assertions, and shared helpers

### 4. Functional Pages

The storefront SHALL include the following pages:

- `/` Home page
- `/shop` Product listing page
- `/shop/[slug]` Product detail page
- `/checkout` Checkout page
- `/account/orders/[orderId]` Authenticated order detail and status page
- `/account` Customer account page

The internal application SHALL include the following pages:

- `/admin` Dashboard
- `/admin/inventory` Inventory management
- `/admin/orders` Order fulfillment hub
- `/admin/orders/[orderId]` Order detail: line items, staff shipment registration, mark shipped / delivered
- `/admin/pos` POS terminal

### 5. Catalog and Variant Model

The catalog SHALL support parent products and sellable product variants.

#### 5.1 Products

A product represents the parent music retail item and SHALL contain:

- Name
- Slug
- Description
- Category
- Brand
- Status
- Product images

#### 5.2 Product Variants

A variant represents the sellable stock-keeping unit and SHALL contain:

- Product reference
- SKU
- Barcode
- Type
- Finish
- Selling price
- Optional compare-at price
- Optional cost
- Active status

A unique combination of `product_id`, `size`, and `color` MUST identify one variant only.

### 6. Inventory Model

Inventory SHALL be controlled at the product variant level.

#### 6.1 Inventory Locations

The system SHALL support named stock locations such as:

- Warehouse
- Retail store
- Returns
- Damaged stock

#### 6.2 Inventory Movements

All stock changes MUST be recorded as immutable inventory movements. Supported movement reasons SHOULD include:

- Opening stock
- Purchase
- Reservation
- Reservation release
- Sale
- Return
- Adjustment
- Damage
- Transfer in
- Transfer out

The platform MUST NOT rely on manual stock overwrites as the only source of truth.

#### 6.3 Stock Reservations

The system SHALL support temporary reservation of variant stock during checkout and POS payment initiation. Reservations MUST expire if payment is not completed within the configured timeout window.

### 7. User and Role Model

The platform SHALL use one canonical user model for both customers and staff.

Supported roles SHALL include:

- `admin`
- `staff`
- `customer`

Google OAuth SHALL be supported through Supabase Auth SSR. Auth sessions and provider identity records SHALL be associated with the canonical user entity.

### 8. Order Management System

The order management system SHALL support both web and POS orders.

#### 8.1 Order Header

An order SHALL contain:

- Order number
- Customer reference
- Billing address
- Shipping address
- Sales channel
- Status
- Currency
- Monetary totals
- Notes
- Creation metadata

#### 8.2 Order Items

Each order item SHALL snapshot the following values at purchase time:

- Variant reference
- SKU
- Product name
- Type
- Finish
- Unit price
- Quantity
- Line total

Catalog updates after purchase MUST NOT mutate historical order-item values.

#### 8.3 Order Channels

Supported channels SHALL include:

- `web`
- `pos`

#### 8.4 Order Statuses

Supported statuses SHALL include:

- `draft`
- `pending_payment`
- `paid`
- `ready_to_ship`
- `shipped`
- `delivered`
- `cancelled`
- `refunded`

### 9. Payment Flow

Payments SHALL follow the selected checkout method. Cash on delivery creates a Pancake COD order and remains pending until Pancake records collection. Online payments create an idempotent HitPay hosted payment request for the selected card or QR Ph/Instapay method; the order remains awaiting completion until a verified, idempotent HitPay webhook or an explicitly authorized reconciliation lookup confirms the matching payment.

The system SHALL support:

- Storefront checkout: Worker validates the Webcake/CMS catalog projection, creates one Pancake COD order, and redirects to the authenticated account order page
- COD payment collection: Pancake POS is the only authority for “paid”; the owner collects cash on delivery and updates the order in POS
- Online payment collection: when enabled, HitPay card (`card_cybersource`) or QR (`qrph_netbank`) payment is reconciled only after signature verification, reference/amount/currency matching, replay protection, and an idempotent database transition
- Payment and order visibility: Pancake is authoritative; Supabase stores the read projection

Any payment webhook MUST be verified before changing payment or order state. The Worker does not invent a paid state from a browser redirect.

An order MUST NOT be marked as paid solely from client-side redirect or return URL state.

### 10. Shipment Flow

Shipment tracking SHALL be integrated through a carrier tracking provider using J&T Express Philippines as the carrier context.

Each shipment read model SHALL support:

- Internal order reference
- Carrier slug
- Tracking number
- External tracking identifier
- Label URL when available
- Shipment status
- Checkpoint text
- Shipment timestamps

The authenticated account order page SHALL render shipment progress from the Pancake order read projection, including metadata updated by Pancake webhook events. Public order-tracking routes and anonymous order capabilities are retired.

After checkout begins, the platform MAY email cart recovery using a scoped, expiring cart-recovery capability. That capability is only for restoring the customer’s cart and never grants order or shipment access.

### 11. OMS Processing Flow

The standard Pancake-backed order flow SHALL be:

1. Customer selects a mapped Pancake variation and the Worker rechecks its quote and availability.
2. The Worker creates a COD order in Pancake POS using the canonical address and line snapshot.
3. The Worker stores a customer-scoped read projection and redirects to authenticated account order detail.
4. Payment remains pending until Pancake reports cash collection; status webhooks update the projection monotonically.
5. The owner confirms, packs, and arranges J&T shipment inside Pancake POS.
6. The account page reads the projected order and fulfillment state; CMS remains presentation/read-context only.

Legacy Express, public tracking, and parallel Supabase order-creation flows are not part of the current live path. Cart recovery capabilities may restore a cart only; they never grant order or shipment access.

All live inventory and order mutations MUST pass through Pancake POS or its Worker boundary. CMS writes are limited to presentation metadata.

### 12. SOP Requirements (Pancake implementation)

**Canonical runbook:** Day-to-day operations are documented under **`docs/runbooks/`**, including Pancake configuration, COD collection, projection health, and J&T handoff.

The implementation SHALL satisfy the following when the Pancake integration is configured:

1. **Catalog:** Products, variations, price, stock, and media source from Pancake; CMS may add display metadata only.
2. **Stock:** Availability is rechecked by the Worker before order creation; owners adjust stock in Pancake POS.
3. **Web orders:** Storefront checkout creates one Pancake COD order and account pages read its projection.
4. **Payment:** COD remains pending until cash collection is recorded in Pancake POS; no client redirect marks it paid.
5. **Fulfillment:** Owners pick, pack, and send to J&T from Pancake POS; the storefront does not call J&T directly.
6. **Health:** Daily checks cover Pancake integration, projection/webhook errors, storefront account access, and stuck orders.

**Definition of done (operational):** Every live SKU and order path runs through Pancake POS and the Worker boundary; staff can execute catalog, COD collection, packing, and J&T handoff without developer assistance.

### 13. Runtime responsibilities

**Pancake POS** SHALL own product, variation, live price, stock, order, payment collection, fulfillment, and J&T handoff state.

**Worker (`workers/backend`)** SHALL own the authenticated integration boundary, quote validation, order creation idempotency, projection writes, and verified webhook reconciliation.

**Next.js (`apps/web`, `apps/web`)** SHALL own:

- UI, Supabase Auth SSR sessions, owner CMS presentation controls, and authenticated account pages
- Server Route Handlers that call the Worker boundary with server-held credentials

Webhook processing MUST be idempotent where implemented; persist provider event metadata for replay safety according to the active Pancake and payment-provider contracts.

### 14. Non-Functional Requirements

The platform SHOULD satisfy the following operational goals:

- Shared types across all applications
- Consistent UI primitives across storefront and internal tools
- Clear service boundaries between UI, business logic, and database access
- TypeScript code with linting and tests. Calling a deployment production-ready requires separate operational validation (monitoring, runbooks, provider health)
- Migration-based database evolution
- Copy-pasteable environment configuration
- Deployment compatibility with branch-based staging and production workflows

### 15. Stakeholder business requirements (Universal Music Store intake)

The following rows are taken from the submitted **Business Requirement Form** (`internal/docs/exclusive/Universal Music Business Requirement Form.csv`). The on-disk artifact is a **ZIP** wrapping the CSV export; see `ARCHITECTURE-DELIVERABLE.md` §1 for how to open it.

| Topic | Stated requirement |
|--------|---------------------|
| Business | Universal Music Store |
| Contact | support@universal-music-store.com |
| Current sales channels | Facebook / Instagram |
| Target launch date | 2026-04-10 |
| Scale | 500+ SKU positions / items in stock (stated as “500+”) |
| Product attributes | Category (guitar/electric guitar/acoustic guitar/bass/piano/drums/accessories & gear/etc.); type; finish; **material**; **condition (new / old stock)** |
| Variant / tracking dimensions | Type variants; finish variants; **style variants**; **bundle packs** |
| Additional services | **Custom printing**; **bulk orders**; **custom merch runs** |
| Admin / POS users | Owner; sales clerk; accountant |
| Minimum reorder level | **1000** per SKU (stated in form) |
| Customer Google login | **Yes**: faster checkout |
| Pre-orders when out of stock | **Yes** |
| Payment methods (historical intake snapshot) | **COD only**; current runtime also supports environment-gated HitPay QR/card checkout |
| Promo codes / vouchers | **Yes** |
| Fit/option guide on PDP | **Yes** |
| Return / exchange | Flexibility level **3** (scale in form); details in `docs/Exchange Policy Details.md` |
| J&T pickup address | B16 L45 ACM Paramount Homes, Brgy. Navarro, General Trias, Cavite |
| J&T rate calculation at checkout | **Yes**: by weight / dimensions |
| Tracking notifications | **Yes**: automated SMS **and** email |
| Average parcel weight | **5 kg** (per form; validate with ops: may be ~0.5 kg in practice) |
| Typical parcel dimensions | 10 × 10 × 10 (units assumed cm) |
| Shipping zones | **Separate rules** for Metro Manila, provincial, **international** |
| Business permits (payments) | **Processing** (DTI/SEC + BIR 2303 path in progress) |
| Domain | Not owned yet (“N/A” in form) |
| FB Shop / TikTok Shop | **No** for launch |
| Commercial rules (notes) | Example: **free shipping** when order quantity crosses thresholds (e.g. 10–20+ pieces) |

#### 15.1 As-built vs intake (explicit gaps)

This repository’s **as-built** commerce path is **Pancake POS** for catalog, orders, COD collection, and fulfillment; **Next.js** for storefront, account, and owner CMS UI; **Worker** for integration and projections; and **Supabase** for platform data and auth. Public tracking routes are retired. Historical migrations and compatibility files may remain for database upgrade safety, but current applications do not use them as live order authority.

The **as-built** slice **does not yet implement** every stakeholder cell above. Track these deltas in backlog, not as optional “nice-to-haves” when the business has already answered **Yes**:

- **Payments:** Checkout supports cash on delivery through Pancake and environment-gated HitPay card/QR hosted payments. HitPay production availability still requires production credentials, the configured webhook endpoint, and a successful sandbox-to-production verification run; browser return URLs never make an order paid.
- **Catalog:** **Material**, **condition**, **style**, and **bundle** constructs belong in Pancake fields or CMS presentation metadata according to the ownership map in `docs/architecture/feature-map.md`.
- **Pre-orders:** Requires sellable state when `available_qty = 0`, distinct reservations, and fulfillment SLAs.
- **Shipping:** Automatic J&T rating by weight/dimensions + **zone tables** (Metro / provincial / international) and “free shipping at N pieces” need quote service + rules engine + tests.
- **Notifications:** **Resend** may send checkout-started or order updates when configured; cart recovery links are scoped capabilities and never signed public order-tracking links.
- **Reorder / low stock:** Intake states **1000** minimum per SKU; wire to low-stock jobs and admin surfacing.
- **Customer Google OAuth:** Supabase Auth SSR is the runtime; **account linking** and **order history by user** remain productized per §7–8.

### 16. Pancake and Webcake as the current system boundary

Pancake POS is the system of record for live catalog, stock, orders, COD collection, and fulfillment. The storefront uses the Worker boundary for quote validation and COD order creation, then reads the authenticated account order projection. Webcake CMS controls owner-facing presentation metadata and must not become a second commerce database.

**Production operations** follow the active runbooks under **`docs/runbooks/`** in conjunction with **§12** above. Historical cutover artifacts may still exist under `internal/docs/exclusive/`, but the checked-in `docs/` tree is the maintained reference set for this repository.

## Rationale

The layout separates public storefront, owner CMS, Worker integration, and Pancake operations so each layer can change on its own schedule while one operational model serves live traffic. Next.js handles UI and sessions, the Worker handles integration and projections, and Pancake holds commerce rules and fulfillment state.

## Security Considerations

Payment and fulfillment webhooks MUST be verified before mutating projection state. All privileged owner routes MUST require authenticated staff roles, and customer routes MUST be isolated from internal operations. Sensitive credentials including OAuth secrets, payment secrets, API keys, and database connection strings MUST be stored in environment variables and never exposed in client bundles. Inventory and fulfillment changes SHOULD remain auditable in Pancake and projection event records.

## Copyright

Copyright (c) 2026 @JustineDevs. All rights reserved.
