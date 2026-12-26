# Current data ownership and projection contract

This is the current ownership contract for the consolidated storefront, Worker,
Pancake POS, UVS CMS, and Supabase platform data. Historical migrations may
retain older column names for upgrade safety, but new runtime code follows this
document and `docs/architecture/feature-map.md`.

## Source-of-truth matrix

| Domain | Operational owner | Storefront use | CMS use |
| --- | --- | --- | --- |
| Products and variations | Pancake POS | Reads the mapped catalog projection | Displays/edit presentation metadata only |
| Price and stock | Pancake POS | Worker rechecks quote and availability | Never edits live values |
| Product media | Pancake POS for commerce media; CMS for editorial media | Renders the resolved media contract | Manages editorial assets and placement |
| Navigation, sections, copy, SEO | UVS CMS / Supabase CMS tables | Reads published revision | Owner-editable with draft/publish workflow |
| Customer identity and sessions | Supabase Auth + storefront account model | Authenticated account and checkout | No direct ownership |
| Cart | Storefront session + Worker cart boundary | Checkout state | No direct ownership |
| Order creation | Pancake POS through Worker | Creates COD order through server boundary | No order mutation |
| COD collection | Pancake POS | Reads pending/paid projection state | No payment mutation |
| Fulfillment and J&T handoff | Pancake POS | Reads projected shipment state | Links to operational source only |
| Customer order history | Worker read projection | Authenticated `/account/orders` | No public tracking capability |
| Audit and reconciliation | Worker event/projection records | Not directly exposed | Health and read-only diagnostics |

## Metadata flow

```text
Pancake catalog/order state ──> Worker validation + webhook reconciliation
                                      │
                                      ├──> Supabase read projections ──> storefront/account
                                      │
UVS CMS draft ──publish──────────────┴──> presentation metadata ──> storefront
```

The two streams may be joined for display, but CMS metadata must not overwrite
Pancake product, variation, price, stock, payment, or fulfillment fields.

## Canonical projection fields

### Catalog

The catalog projection must preserve the external Pancake shop/product/variation
identifiers, title, slug/handle, description, media, variation attributes,
currency, price, stock, availability, source timestamps, and raw source metadata.
The `webcake_*` fields used by the storefront are mapping identifiers, not a
second product authority.

### Orders

The order projection must preserve organization/shop identity, external Pancake
order ID, checkout idempotency key, customer identity, COD payment method,
Pancake status and status name, derived storefront status, currency and minor-unit
totals, line snapshots, shipping address, shipment/tracking metadata when
Pancake supplies it, source timestamps, and raw event payloads.

COD is `payment_pending` until Pancake reports collection. A browser redirect,
CMS action, or optimistic client state cannot mark the order paid.

## Allowed writes

- Owners create/update products, variations, price, stock, orders, COD collection,
  packing, shipment arrangement, and J&T handoff in Pancake POS.
- The Worker creates the Pancake order on behalf of checkout, performs idempotency
  and validation, and reconciles verified Pancake events into projections.
- CMS owners edit draft/published presentation metadata, page structure, media
  placement, SEO, navigation, and preview state.
- Storefront customers edit only their permitted profile, address, cart, and
  checkout inputs.

No CMS or storefront route may mutate Pancake fulfillment or call J&T directly.

## Drift rules

1. If Pancake and CMS disagree on a live commerce field, Pancake wins.
2. If an order projection is missing, account order reads fail closed or recover
   from a verified Pancake reconciliation; they must not invent a paid or shipped state.
3. Webhook updates are monotonic by source event time and deduplicated by event key.
4. Cart-recovery capabilities restore carts only and never expose order or shipment data.
5. Every new cross-system field must be added to `feature-map.md`, its projection
   schema, and a focused test before it is used in UI.

## Retired surfaces

Public anonymous order tracking and signed public tracking links are retired.
Customer order status is available through authenticated account order pages only.
Historical migrations and archived audit documents are retained for upgrade and
forensics; they are not runtime ownership contracts.
