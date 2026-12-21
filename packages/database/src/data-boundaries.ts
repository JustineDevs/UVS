/**
 * UVS platform boundaries.
 *
 * Webcake/Pancake is the sole authority for commerce data. UVS stores only
 * storefront presentation, tenant configuration, identity/access, and small
 * derived projections required to render and validate the storefront.
 */
export const WEBCAKE_COMMERCE_DOMAINS = [
  "product_catalog", "variant_pricing", "inventory_stock", "cart_checkout",
  "orders_and_statuses", "customers", "discounts_and_promotions", "fulfillment", "pos", "crm",
] as const;

export type AppSurface = "storefront" | "admin" | "api" | "internal";
export type PlatformTableKind = "platform" | "projection" | "derived";
export type PlatformTableBinding = { surfaces: AppSurface[]; kind: PlatformTableKind; notes: string };

/** Tables that remain in UVS after commerce ownership is delegated to Webcake. */
export const PLATFORM_TABLE_BINDINGS: Record<string, PlatformTableBinding> = {
  users: { surfaces: ["admin", "api", "storefront"], kind: "platform", notes: "UVS staff identity and access records." },
  staff_permission_grants: { surfaces: ["admin", "api"], kind: "platform", notes: "UVS staff authorization only." },
  storefront_customer_profiles: { surfaces: ["storefront"], kind: "platform", notes: "Optional storefront profile presentation; Webcake remains customer authority." },
  storefront_home_content: { surfaces: ["storefront", "admin"], kind: "platform", notes: "CMS content and layout; product data is resolved from Webcake." },
  storefront_public_metadata: { surfaces: ["storefront", "admin"], kind: "platform", notes: "SEO, AEO, GEO, branding, and public site metadata." },
  platform_runtime_settings: { surfaces: ["storefront", "admin", "api"], kind: "platform", notes: "Tenant-scoped non-secret storefront configuration." },
  webcake_catalog_shop_bindings: { surfaces: ["admin", "api", "internal"], kind: "projection", notes: "Tenant-to-Webcake shop binding and webhook reconciliation state." },
  webcake_catalog_read_projection: { surfaces: ["storefront", "admin", "api", "internal"], kind: "projection", notes: "Normalized read cache; Webcake remains product, price, stock, and sellability authority." },
  webcake_catalog_variation_projection: { surfaces: ["storefront", "api", "internal"], kind: "projection", notes: "Normalized variation identity used to validate checkout lines." },
  webcake_catalog_event_inbox: { surfaces: ["api", "internal"], kind: "derived", notes: "Bounded webhook inbox for idempotent projection refresh and recovery." },
  storefront_cart: { surfaces: ["storefront", "api", "internal"], kind: "derived", notes: "Ephemeral storefront checkout intent; Pancake/Webcake remains order, payment, inventory, and customer authority." },
  storefront_cart_address: { surfaces: ["storefront", "api", "internal"], kind: "derived", notes: "Checkout-only delivery details attached to a storefront cart intent." },
  storefront_cart_line_item: { surfaces: ["storefront", "api", "internal"], kind: "derived", notes: "Checkout line snapshot used to validate a storefront cart before provider order creation." },
  pancake_order_sagas: { surfaces: ["api", "internal"], kind: "platform", notes: "Durable order-create orchestration state; never customer-facing authority." },
  pancake_order_saga_events: { surfaces: ["api", "internal"], kind: "derived", notes: "Append-only order saga events and pending outbox records." },
  product_reviews: { surfaces: ["storefront", "admin"], kind: "derived", notes: "Optional storefront user-generated content keyed by Webcake product identifiers." },
  product_qa_entries: { surfaces: ["storefront", "admin"], kind: "platform", notes: "Optional curated content associated with a Webcake product." },
  campaigns: { surfaces: ["admin", "api"], kind: "platform", notes: "Optional marketing content; not CRM authority." },
};

/** Commerce-shaped table names forbidden in new UVS migrations. */
export const WEBCAKE_EXCLUSIVE_TABLE_NAMES = new Set<string>([
  "order", "orders", "cart", "carts", "product", "products", "variant", "variants", "line_item", "line_items",
  "payment_session", "payment_collection", "inventory_item", "inventory_level", "stock_location", "fulfillment", "fulfillments",
  "region", "regions", "sales_channel", "sales_channels", "price_list", "price", "prices", "customer", "customers",
]);

export function isWebcakeExclusiveTableName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return Boolean(normalized) && !normalized.includes("_") && WEBCAKE_EXCLUSIVE_TABLE_NAMES.has(normalized);
}
