import type { WorkerDatabaseClient } from "./database.ts";

type InventoryRow = {
  variant_id: string;
  manage_inventory: boolean | null;
  stocked_quantity: string | number;
  reserved_quantity: string | number;
  incoming_quantity: string | number;
  available?: boolean | null;
  availability?: string | null;
};

type InventoryScope = {
  organizationId?: string;
  shopId?: string;
};

export type InventoryAvailability = {
  variantId: string;
  manageInventory: boolean;
  stockedQuantity: number;
  reservedQuantity: number;
  incomingQuantity: number;
  availableQuantity: number;
};

export async function getVariantAvailability(
  variantId: string,
  database: WorkerDatabaseClient,
  scope: InventoryScope = {},
): Promise<InventoryAvailability | null> {
  const normalized = variantId.trim();
  if (!normalized || normalized.length > 255) return null;
  const values: unknown[] = [normalized];
  const filters = ["pancake_variation_id = $1"];
  if (scope.organizationId?.trim()) {
    values.push(scope.organizationId.trim());
    filters.push(`organization_id = $${values.length}`);
  }
  if (scope.shopId?.trim()) {
    values.push(scope.shopId.trim());
    filters.push(`shop_id = $${values.length}`);
  }
  const result = await database.query<InventoryRow>(
    `SELECT v.pancake_variation_id AS variant_id,
            true AS manage_inventory,
            COALESCE(v.remain_quantity, 0) AS stocked_quantity,
            COALESCE(checkout_holds.reserved_quantity, 0) AS reserved_quantity,
            0 AS incoming_quantity,
            v.available,
            v.availability
     FROM public.pancake_catalog_variation_projection v
     JOIN public.pancake_catalog_shop_bindings b
       ON b.organization_id=v.organization_id
      AND b.shop_id=v.shop_id
      AND b.enabled=true
      AND b.reconcile_status='completed'
     LEFT JOIN LATERAL (
       SELECT COALESCE(SUM(h.quantity), 0) AS reserved_quantity
       FROM public.checkout_inventory_holds h
       WHERE h.organization_id=v.organization_id
         AND h.variant_id=v.pancake_variation_id
         AND h.status='active'
         AND h.expires_at > now()
     ) checkout_holds ON true
     WHERE ${filters.map((filter) => filter.replaceAll("pancake_variation_id", "v.pancake_variation_id").replaceAll("organization_id", "v.organization_id").replaceAll("shop_id", "v.shop_id")).join(" AND ")}
     ORDER BY v.updated_at DESC
     LIMIT 1`,
    values,
  );
  const row = result.rows[0];
  if (!row) return null;
  const stockedQuantity = Math.max(0, Number(row.stocked_quantity));
  const reservedQuantity = Math.max(0, Number(row.reserved_quantity));
  const incomingQuantity = Math.max(0, Number(row.incoming_quantity));
  const providerAvailable =
    row.available !== false &&
    row.availability !== "unavailable" &&
    row.availability !== "blocked";
  return {
    variantId: row.variant_id,
    manageInventory: row.manage_inventory !== false,
    stockedQuantity,
    reservedQuantity,
    incomingQuantity,
    availableQuantity: providerAvailable
      ? Math.max(0, stockedQuantity - reservedQuantity)
      : 0,
  };
}

export async function handleInventoryAvailabilityRequest(
  request: Request,
  database: WorkerDatabaseClient,
  variantId: string,
  scope: InventoryScope = {},
): Promise<Response> {
  if (request.method !== "GET")
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  const availability = await getVariantAvailability(variantId, database, scope);
  if (!availability)
    return new Response(
      JSON.stringify({ type: "not_found", message: "Variant not found" }),
      {
        status: 404,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      },
    );
  return new Response(JSON.stringify({ availability }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
