# UVS feature and metadata map

This is the owner-facing contract for the UVS CMS, storefront, Worker, and
Pancake POS boundary. It keeps presentation metadata separate from commerce
state and makes the courier handoff explicit.

## Ownership map

| Feature | POS / Pancake | Worker | Storefront | CMS / Webcake |
| --- | --- | --- | --- | --- |
| Product identity | Owns product, variation, SKU/barcode, category | Reconciles to tenant projection | Reads sellable projection | References product/variation IDs in blocks; never edits identity |
| Price and stock | Owns current price, stock, availability | Validates and projects snapshot | Displays quote and rechecks at checkout | Displays editorial content only |
| Product media | Owns source media when supplied by POS | Normalizes safe image metadata | Renders approved projection images | May add presentation assets without replacing commerce media |
| Homepage/product layout | Not applicable | Delivers published CMS blocks | Renders published blocks | Owns draft, preview, publish, navigation, and component props |
| Customer profile/address | POS receives order details | Authenticates customer and projects order read data | Collects and displays customer-owned data | No customer/order mutation surface |
| Order creation | Receives the order as POS order of record | Validates quote, creates Pancake order, stores read projection | Starts checkout and redirects to `/account/orders/{id}` | Shows integration/read status only |
| COD payment | Collects cash on delivery; status stays pending until collection | Maps Pancake status/webhooks to payment state | Explains the next customer action | Does not mark payment paid |
| HitPay online payment | Merchant account and enabled card/QR methods | Creates hosted payment request, records attempt, verifies signed webhook, reconciles idempotently | Collects customer/address data and shows hosted checkout / payment state | Shows integration health only; cannot mark payment paid |
| Fulfillment | Confirms, packs, arranges pickup | Stores read-only projected fulfillment state | Shows current state and preparation guidance | Does not rewrite fulfillment state |
| J&T courier | Pancake POS sends the arranged shipment to the configured courier | Does not call J&T directly | Reads shipment/tracking state when projected | Links owner to the POS workflow, not a second courier control plane |

## Canonical metadata flow

```text
Pancake POS product/order metadata
          │
          ├── catalog reconciliation ──> pancake_catalog_variation_projection
          │                                  │
          │                                  ├── storefront catalog/quote
          │                                  └── CMS product references
          │
          ├── checkout create ──> Pancake order
          │                          │
          │                          └── pancake_order_read_projection
          │                                ├── account order history/detail
          │                                ├── webhook status updates
          │                                └── CMS owner read context
          │
          └── online payment ──> HitPay hosted checkout ──> signed webhook
                                      │                         │
                                      └── payment attempt ───────┴──> idempotent paid transition
          │
          └── POS owner operation ──> arrange shipment ──> J&T
```

## Stable field contract

### Catalog projection

- Identity: `organization_id`, `shop_id`, `pancake_product_id`,
  `pancake_variation_id`, `sku`, `barcode`.
- Display: `name`, `description`, `images`, `category`, `attributes`.
- Commerce: `price_major`, `price_minor_unit_scale`, `currency_code`,
  `remain_quantity`, `availability`, `purchase_mapping`.
- Freshness: `source_created_at`, `source_updated_at`, `synced_at`.

The storefront may cache the projection, but checkout must use the Worker
quote and revalidate availability. CMS blocks may store only references and
safe editorial overrides such as `label`, `badge`, or `featured`.

### Order read projection

- Identity: `organization_id`, `shop_id`, `external_order_id`,
  `idempotency_key`.
- Customer scope: normalized email, name, and phone.
- Payment: `payment_method`, `payment_status`, `currency_code`.
- State: `pancake_status`, `pancake_status_name`, `storefront_status`,
  `fulfillment_status`.
- Snapshot: `items`, `shipping_address`, `shipping_fee_minor`,
  `total_discount_minor`, `total_minor`, `metadata`, `raw_payload`.
- Freshness: `source_created_at`, `source_updated_at`, `updated_at`.

COD remains `pending` until Pancake reports collection. Shipping progress may
advance independently, but the customer-facing copy must never say payment is
confirmed before cash is collected.

For HitPay, the Worker passes the checkout customer's name, email, phone, and
shipping address into the payment request. The payment request reference is tied
to the internal order and payment attempt. A successful browser return is only a
navigation signal; the Worker marks the payment paid only after a verified HitPay
event (or a matching authoritative status reconciliation) passes the amount,
currency, reference, and idempotency checks.

## CMS control contract

The owner-facing CMS supplies the interaction model for content editing:

- left rail: section/component palette;
- top controls: add, layers, preview, save, publish, undo/redo;
- right properties panel: selected block settings and validation;
- desktop/mobile viewport controls;
- clear selection state and keyboard-focusable controls.

Our CMS mirrors those controls for content editing, while integration state is
read-only and clearly labeled. A CMS user can publish a presentation change,
but cannot change Pancake product price/stock/order status or dispatch a J&T
shipment. Those actions remain in Pancake POS.

## Drift rules

1. A missing or stale catalog projection is not an invitation to invent price
   or stock; fail closed and reconcile.
2. A new Pancake order must be readable by its external ID without an internal
   `order_` prefix.
3. Duplicate checkout requests replay the same idempotent result.
4. Webhooks update the projection only when their source timestamp is not older
   than the stored source timestamp.
5. CMS publication failures must not mutate POS commerce data.
6. POS/courier failures remain visible as fulfillment state; they do not get
   rewritten as payment failures.
