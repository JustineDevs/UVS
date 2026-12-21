# Pancake POS Logistics Bridge Map

This runbook records the current Pancake POS bridge pattern in the repo and the shape we should preserve going forward.

## Reference Pattern

The external reference in the companion Basiq project under `.internal/reference/J&T` is a direct carrier client:

- `Create_api.cs` builds a carrier payload, signs it, posts it, then persists order state.
- `Track_api.cs` polls the carrier tracking endpoint and writes scan events locally.
- `Cancel_api.cs` cancels a carrier order and restores inventory / order state.
- `jtexpress.js` shows the same idea in a smaller JS client: build body, sign, POST, read result.

The official Pancake POS API docs entry point is `https://docs.pancake.biz/pos/api/#tag/webhook`.
The rendered OpenAPI spec for Pancake POS exposes these order endpoints:

- `GET /shops`
- `GET /shops/{SHOP_ID}/orders`
- `GET /shops/{SHOP_ID}/orders/{ORDER_ID}`
- `POST /shops/{SHOP_ID}/orders`
- `POST /shops/{SHOP_ID}/orders/arrange_shipment`
- `POST /shops/{SHOP_ID}/orders/get_tracking_url`
- `GET /shops/{SHOP_ID}/orders_returned`

The webhook-related schemas in the spec describe payloads for orders, products, inventory, customers, and auto-call responses. The spec does not surface a standalone webhook callback path in the same way it surfaces order and warehouse endpoints, so we should not invent one in code or docs.

## Current Repo Pattern

The Cloudflare Worker is the integration and read-projection boundary. The web application is a UI/API gateway and does not call a separate commerce engine or the J&T API directly.

Relevant files:

- `workers/backend/src/pancake-catalog.ts` owns the Pancake catalog and reconciliation projection.
- `workers/backend/src/courier-telemetry.ts` validates signed, tenant-bound courier telemetry and writes only for an assigned/in-transit shipment.
- `workers/backend/src/router.ts` and `workers/backend/src/native-route-dispatch.ts` expose the signed telemetry ingress at `/api/integrations/couriers/telemetry` behind the APP database gate.
- `apps/web/src/app/api/admin/orders/export-pancake-pos-csv/route.ts` exports from the Worker-owned order data.
- `apps/web/src/lib/courier-registry.ts` lists supported courier choices.
- `apps/web/src/app/(public)/account/orders/[orderId]/page.tsx` renders customer order state via the authenticated Worker read model.

There is currently no `delivery-admin.ts`, staff shipment-mutation route, or
web application proxy for `/api/admin/delivery-logistics/shipments` in this
repository. The owner CMS therefore must not claim to provide one.

Pancake POS is the logistics integration bridge. Do not add J&T API credentials or
direct J&T network calls unless the product integration changes explicitly.

## Boundary Model We Should Keep

Use the carrier reference for contract shape, but keep business state in the platform:

1. Pancake POS owns shipment creation, delivery status, COD collection, and provider-side J&T actions.
2. Pancake webhooks or reconciliations update the Worker read projection monotonically.
3. Owner CMS has no shipment mutation control plane; it exposes source context and operational links only.
4. Authenticated account orders are read-only and render the Worker-owned projection.

## Gaps Compared With the Reference

The reference sample is simple and direct. Our platform is safer, but there are still gaps:

- The reference has explicit create, arrange shipment, inquiry, and tracking URL examples. Our code now follows the documented Pancake order family, and we should not rely on a non-existent print endpoint.
- The reference keeps carrier state in a single imperative flow. Our platform keeps Pancake as the operational owner and separates the Worker projection from storefront display.
- The reference sample shows direct polling. Our repo is mostly webhook-driven. That is better, but we still need explicit operational docs for fallback polling if webhook delivery fails.
- The reference uses carrier payloads as the immediate source of truth. Our system relies on Pancake order state and the Worker projection as the source of truth for the customer view.

## Current Verification State

Verified directly in the repo:

- J&T webhook parsing and signature verification succeed.
- J&T status mapping resolves `SIGNED -> delivered`.
- Delivered webhook events update order metadata and merge payment attempt payloads.
- COD capture runs once for delivered events when the payment is uncaptured.

## Recommended Next Work

If we extend J&T support, do it in this order:

1. Keep provider callbacks and projection reconciliation in Worker routes.
2. Keep shipment creation and status changes in Pancake POS.
3. Do not add owner CMS shipment mutations.
4. Keep authenticated account order status read-only.
5. Add an explicit cancel flow only if the business actually needs carrier-side cancellations.
6. Add fallback polling only if webhook delivery reliability is proven to be insufficient.
