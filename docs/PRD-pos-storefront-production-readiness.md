# PRD: Pancake POS–Backed Storefront Production Readiness

Status: Historical planning snapshot — runtime truth is maintained in `docs/operator-notes.md` and the active Worker contracts
Owner: Universal Music Store
Date: 2026-12-09

This PRD captured the earlier COD-first rollout and uses “COD only” in several
acceptance criteria. The current implementation also supports configured HitPay
QR Ph/card checkout and signed, idempotent webhook reconciliation. Treat those
criteria as historical scope decisions, not as evidence that online payment is
disabled today.

## 1. Objective

Make the storefront production-ready while Pancake POS remains the system of record for commerce data. The storefront must present published catalog data, collect customer delivery information, create COD orders, and expose customer-facing order status without creating a second authoritative product, inventory, customer, payment, or fulfillment ledger.

The implementation must cover the public storefront, product discovery, quick view, PDP, bag, checkout, profile, orders, tracking, returns/help content, CMS/builder seams, and the backend synchronization/operational controls that support them.

## 2. Source-of-truth boundary

Pancake POS owns:

- Product identity, SKU, barcode, name, description, category, product status, media references, and variant identity.
- Variant options, price, currency, inventory quantity, sellable quantity, waiting quantity, and availability.
- Customer identity as reconciled to the POS customer record, customer status, level, assignee, order history, delivered count, spend, returns, and created date.
- Order identity, payment mode, order totals, courier, delivery address, tags, notes, delivery deadline, fulfillment status, return/cancellation state, and courier notes.
- Shipping couriers, delivery zones, courier fees, package dimensions, declared value, non-delivery rules, and shipping reconciliation.

The storefront/CMS owns:

- Public presentation, navigation, editorial content, merchandising placement, CMS components, preview sessions, and SEO metadata.
- Cart interaction and temporary cart state.
- Checkout form UX and customer consent collection.
- Customer-facing confirmation, tracking, support, and return instructions.

The Worker is the only server-side commerce boundary. Browser code must not call Pancake directly or receive POS credentials.

## 3. Verified POS mapping

### 3.1 Product dossier

Observed POS product controls and fields:

- Product ID and product name.
- Image count, category, variant count, video indicator.
- Total stock in, sellable stock, waiting for shipping, total stock, selling price, incoming stock, and total remaining value.
- Product enable/disable switch.
- Product create, import, export, print, search, product/variant view, and warehouse selection.
- Product expansion showing variant name/SKU, attributes, weight, total quantity, sellable stock, stock, selling price, last imported price, and remaining value.
- Warehouse actions: stocktaking, stock in, stock out, defective products, warehouse transfers, and stock movements.

Required storefront mapping:

| POS field | Storefront consumer | Contract requirement |
|---|---|---|
| Product ID | Product links, cart reconciliation, checkout lines | Stable opaque ID; never use title as identity |
| Product name | Cards, quick view, PDP, bag, checkout | Required and non-empty |
| Handle/slug | Shop/PDP URLs, SEO | Stable, unique, URL-safe |
| Description | PDP | Sanitized, optional with safe fallback |
| Images/thumbnail | Cards, gallery, related products, SEO | At least one valid image or controlled fallback |
| Category | Shop filters, collections, breadcrumbs | Stable category ID and handle |
| Variant ID | PDP selection, cart, quote, order | Required for every purchasable line |
| SKU/barcode | PDP/admin diagnostics/order reconciliation | Preserve when present; never display sensitive internal data by default |
| Options/attributes | PDP selectors and specification table | Normalize to `{name,value}` and distinguish option values from descriptive attributes |
| Price/currency | Cards, PDP, bag, quote, checkout | Server-authoritative minor-unit or exact currency contract |
| Sellable/available quantity | Availability, cart, quote, order | Define reserved/waiting/sellable semantics explicitly |
| Product status | Public catalog filtering | Only published/active products are public |
| Metadata | Best seller, brand, specs, related products | Versioned allowlisted keys; malformed metadata is ignored safely |

Required merchandising metadata contract:

```json
{
  "best_seller": true,
  "brand": "Venus",
  "attributes": [
    { "name": "Instrument type", "value": "Electric acoustic guitar" },
    { "name": "Action", "value": "Low action" },
    { "name": "Truss rod", "value": "With truss rod" },
    { "name": "Quality", "value": "Premium quality" }
  ]
}
```

This is a mapping contract, not permission for the storefront to mutate POS metadata automatically. Owner/admin UI must be added separately if merchandising fields need editing.

### 3.2 Customer dossier

Observed POS customer controls and fields:

- All, wholesale, and retail segments.
- Customer search, import, export, and create customer.
- Customer name, status, customer level, assignee, date of birth, number of orders, delivered orders, spent amount, last purchase date, creator, return order count, and created date.

Required storefront mapping:

- Authenticated identity must reconcile to a POS customer ID where available.
- Profile must store display name, email, phone, and shipping addresses.
- Checkout may use saved addresses but must permit manual completion when the profile service is unavailable.
- Order history must join Webcake order IDs to POS order IDs.
- POS customer status and consent-related fields must not be exposed unless explicitly approved for customer display.
- Customer creation/update must be an explicit backend operation with idempotency and audit logging.

### 3.3 Order dossier

Observed POS order controls and fields:

- All, in-store, and online channels.
- Order search, import, export, create order, bulk selection, operations, delayed delivery, position, and status filters.
- Order ID, courier, tags, notes, customer, phone, delivery address, courier notes, products, delivery deadline, created/updated timestamps, total amount, and status.
- Statuses include new, awaiting stock, confirmed, packing, pending shipment, shipped, delivered, cancelled, abandoned, and reconciliation/failure states.

Required storefront mapping:

- Checkout sends variant IDs, quantities, customer identity, phone, email, shipping address, delivery note, shipping method, the selected enabled payment method, and an idempotency key.
- Worker creates the order in Pancake and records the external order ID.
- Confirmation displays the external order reference safely.
- Account orders and tracking map POS status to a stable storefront status enum.
- Courier, tracking, delivery deadline, failed-delivery reason, cancellation, and return states must be synchronized through webhook or reconciliation jobs.

### 3.4 Payment dossier

Observed POS state includes COD order totals. POS settings also expose QR/manual transfer and automatic-payment configuration.

Current runtime contract:

- Public checkout exposes COD plus the HitPay card and QR Ph methods only when
  those methods are enabled by the Worker quote and configured in the merchant
  account.
- The Worker owns payment-method allowlisting, idempotency, and webhook
  verification. The browser cannot mark an order paid.
- Pancake POS remains the authority for COD collection and fulfillment. HitPay
  is the authority for hosted card/QR payment completion, with the Worker
  projection updated only by verified provider state.
- Any additional payment method requires a separate design, security review,
  and production gate.

Historical note: this dossier previously described a COD-only release. That
description is retained in repository history, but it is no longer the current
runtime contract.

### 3.5 Shipping dossier

Observed POS settings include couriers, courier fees, delivery zones, non-delivery zones, package dimensions, declared value, shipping tags, automatic fee calculation, automatic courier selection, and shipping reconciliation.

Required mapping:

- Checkout address must produce a server-side shipping quote.
- Quote must include currency, shipping amount, selected method, serviceability, and reason when unavailable.
- The Worker must validate the quote again during order creation.
- Storefront must not claim “nationwide” when the POS courier configuration excludes a destination.
- Courier status and fee discrepancies must be visible to operators.

### 3.6 CMS/builder dossier

Required CMS behavior:

- Draft API is preview-only and protected by a signed short-lived session.
- Production reads published content only.
- Preview responses use no-store and noindex/no-follow headers.
- Publish/unpublish/archive events invalidate the affected storefront path and catalog-derived cache tags.
- Builder component props are validated against the canonical component registry.
- Preview tokens and draft credentials never enter browser-visible production environment variables.

## 4. Storefront page and control requirements

### Home, shop, search, collections

- Render active POS products only.
- Show image, name, price, availability, best-seller badge, and category consistently.
- Support loading, empty, unavailable, retry, and stale-data states.
- Search and filters must use the same catalog contract as the home grid.
- Product links must resolve to stable PDP routes.

### Quick view and PDP

- Display authoritative price and availability.
- Display normalized attributes and variant options.
- Prevent adding an unavailable variant.
- Provide a reliable image fallback and accessible gallery controls.
- Show related products only when their IDs/handles resolve.
- Generate product metadata and structured data from the same mapped product.

### Bag/cart

- Persist guest cart safely.
- Merge guest and authenticated cart without duplicate lines.
- Reconcile price, availability, and product media before checkout.
- Remove invalid or zero quantities.
- Explain stock/price changes before continuing.

### Checkout

- Support COD only.
- Support saved address selection and manual address entry.
- Support Philippine address hierarchy and phone validation.
- Location services remain optional and must never block manual checkout.
- Quote shipping server-side.
- Require terms acceptance.
- Disable submission while quote, address, or order creation is invalid/in-flight.
- Use idempotency and safe retry behavior.
- Never submit a real order in automated stress tests.

### Account, orders, tracking, returns

- Authenticate safely and handle session expiry.
- Display profile and saved addresses.
- Display orders using reconciled POS/Webcake IDs.
- Show customer-safe status and tracking information.
- Provide return/cancellation instructions and a support path.
- Never expose another customer’s order by guessing an ID.

## 5. Production gates

### Safe to perform locally/sandbox

- Read-only POS mapping.
- Type checks, lint, unit tests, contract tests, and route smoke tests.
- Local Worker and storefront startup.
- Sandbox catalog reconciliation with test credentials.
- Preview CMS validation.
- Browser interaction tests that do not submit orders or mutate POS records.

### Requires explicit production approval

- Cloudflare Worker production deployment.
- Changing production secrets, organization IDs, Hyperdrive, queues, or webhooks.
- Enabling Pancake order creation in production.
- Changing POS payment, shipping, courier, or order automation settings.
- Creating, cancelling, editing, or submitting real orders.
- Uploading or changing production product media.

### Production must remain blocked until

- Production organization IDs replace placeholders.
- Production POS shop binding and credentials are verified.
- COD-only enforcement passes backend tests.
- Shipping quote and courier behavior are verified against the configured POS rules.
- Catalog image/attribute quality checks pass.
- Order creation idempotency and retry tests pass in sandbox.
- Webhook/reconciliation queues and dead-letter monitoring are operational.
- Rollback and restore procedures are exercised.

## 6. Implementation phases

### Phase 1: Contract and observability

- Add typed POS-to-storefront mapping contracts.
- Add data-quality diagnostics for missing image, handle, price, variant, attribute, and availability fields.
- Add correlation IDs to catalog, quote, order, webhook, and reconciliation paths.
- Add operator-visible sync health and last-success timestamps.

### Phase 2: Catalog and PDP completeness

- Normalize product metadata and attributes.
- Add controlled image fallback.
- Fix variant selector behavior for one-option and multi-option products.
- Add catalog quality gate before public publication.

### Phase 3: Cart and checkout safety

- Enforce COD at every layer.
- Implement shipping quote validation and address serviceability.
- Reconcile cart lines immediately before order creation.
- Verify idempotent order retries in sandbox.

### Phase 4: Customer and order lifecycle

- Reconcile customer IDs.
- Synchronize order status, courier, tracking, returns, and cancellation states.
- Complete confirmation, order-history, tracking, and support flows.

### Phase 5: Stress verification and release decision

- Run browser interaction matrix across all public pages and controls.
- Run backend contract, unit, integration, and queue tests.
- Run sandbox-only checkout lifecycle with no real order submission.
- Run production preflight without deployment.
- Deploy only after every P0/P1 gate is green and production approval is explicit.

## 7. Acceptance criteria

- Every public product has a stable ID, handle, price, variant, availability state, and usable image or approved fallback.
- Every displayed product attribute is traceable to an allowlisted POS metadata key.
- Every cart line is revalidated against current POS-backed catalog data before checkout.
- COD is the only public payment method and non-COD requests are rejected server-side.
- Shipping quotes are serviceable, authoritative, and rechecked during order creation.
- Shipping serviceability is fail-closed: live checkout requires an explicit POS-reviewed province allowlist and verification flag; local simulation is the only profile allowed to bypass that external configuration.
- Duplicate checkout retries cannot create duplicate Pancake orders.
- Customer and order records remain traceable across storefront, Worker, and POS IDs.
- Webhooks and scheduled reconciliation recover from failures and expose dead-letter work.
- Preview content is protected and never indexable.
- All critical browser controls have visible loading, disabled, error, success, keyboard, and mobile behavior.
- Production preflight passes without placeholder configuration.

## 8. Current release decision

Current state: **sandbox/local implementation may proceed; production deployment is not safe yet.**

Known blocker: production organization configuration still contains placeholder values, and POS-to-storefront image, attribute, inventory, shipping, and order-status contracts are not yet fully enforced end to end.

## 9. Verification record and unresolved findings

Verification performed on 2026-12-09 against the local sandbox stack:

- Backend Worker tests: 266 passed.
- Web tests: 416 passed.
- Production build: passed; 161 routes, 167 components, and 624 controls were generated in the application map.
- CMS topology, CMS environment boundary, CMS build boundary, responsive contract, and Worker typecheck: passed.
- Concurrent HTTP stress: 100 requests across Worker health, catalog, storefront health, shop, and checkout: passed.
- Additional route smoke checks for search, collections, and tracking: passed.
- Browser commerce flow against an isolated local production artifact: 3 of 3 tests passed (health/SOP, shop-to-PDP, checkout shell).
- Browser security/admin flow against the same isolated artifact: 11 of 11 tests passed.
- The bundled critical runner now passes cleanly on the canonical sandbox ports: commerce 3 of 3 and security/admin 11 of 11. Its lifecycle cleanup was corrected so each bounded run tears down the prior local stack before the next run.

Live Pancake catalog quality remains incomplete:

- 10 products are returned and all 10 have mapped variants.
- 1 product has no usable image (`v-PURPLE EA`).
- 10 products have no allowlisted POS attributes in the payload.

No production deployment, production secret/configuration change, POS mutation, payment-setting change, or real order submission was performed during this verification. The release decision remains **sandbox/local only** until production tenant configuration, catalog media/attributes, shipping behavior, and queue operations are green.
