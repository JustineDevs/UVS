# Partial fulfillments

Pancake POS represents operational fulfillment. The Worker projects the order-level
state for the authenticated account page; the storefront does not create or edit
shipment records.

## In Pancake POS

Use the order detail workflow to create fulfillments that include a subset of line items and quantities. Subsequent fulfillments can cover remaining quantities until the order is fully fulfilled or canceled.

## In this monorepo

- **Owner operations**: owners confirm, pack, arrange shipment, collect COD, and hand off to J&T in Pancake POS.
- **Worker**: verified Pancake events update `pancake_order_read_projection` monotonically.
- **Storefront**: customers see high-level status on authenticated account order pages. Public tracking routes and customer shipment mutations are retired.
- **Returns**: the storefront links customers to the returns policy; no `/account/orders/[orderId]/return` mutation route exists until a separate return contract is implemented.

## Returns

The storefront links customers to the returns policy. A customer return
mutation endpoint is not part of the current contract; owners process approved
returns and any refund in Pancake POS or the approved operational workflow.
