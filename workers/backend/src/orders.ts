import type { WorkerDatabaseClient } from "./database.ts";
import { verifyWorkerBearerToken } from "./auth.ts";

export type OrderReadEnv = { JWT_SECRET?: string; SUPABASE_URL?: string; DEFAULT_ORGANIZATION_ID?: string };
const MAX_ORDER_OFFSET = 100_000;
type OrderRow = {
  id: string;
  display_id: string | number;
  status: string;
  total: string | number;
  currency_code: string;
  created_at: string;
  item_count: string | number;
};

type CustomerOrderDetailRow = OrderRow & {
  customer_id: string | null;
  email: string | null;
  subtotal: string | number | null;
  tax_total: string | number | null;
  shipping_total: string | number | null;
  discount_total: string | number | null;
  updated_at: string;
  payment_status: string | null;
  fulfillment_status: string | null;
  metadata: Record<string, unknown> | null;
  shipping_address: Record<string, unknown> | null;
};

type CustomerOrderItemRow = {
  id: string;
  title: string | null;
  quantity: number | string;
  unit_price: number | string;
  variant_sku: string | null;
  thumbnail: string | null;
};

type PancakeProjectionRow = {
  id: string;
  external_order_id: string;
  customer_email: string;
  customer_name: string;
  customer_phone: string;
  payment_method: string;
  payment_status: string;
  payment_collection_state: string | null;
  storefront_status: string;
  fulfillment_status: string;
  currency_code: string;
  subtotal_minor: number | string;
  shipping_minor: number | string;
  discount_minor: number | string;
  tax_minor: number | string;
  total_minor: number | string;
  items: unknown;
  shipping_address: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  source_created_at: string | null;
  source_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

function projectionAddress(address: Record<string, unknown> | null) {
  if (!address) return null;
  return {
    first_name: address.fullName ?? null,
    last_name: null,
    phone: address.phoneNumber ?? null,
    address_1: address.address ?? null,
    address_2: null,
    city: address.commune ?? address.district ?? null,
    province: address.province ?? null,
    postal_code: address.postCode ?? null,
    country_code: address.countryCode ?? null,
  };
}

function projectionItems(items: unknown) {
  if (!Array.isArray(items)) return [];
  return items.flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const item = value as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : "";
    if (!id) return [];
    const quantity = Number(item.quantity ?? 0);
    const unitPrice = Number(item.unit_price ?? 0);
    return [{
      id,
      title: typeof item.title === "string" ? item.title : "Music item",
      quantity: Number.isFinite(quantity) ? quantity : 0,
      unit_price: Number.isFinite(unitPrice) ? unitPrice : 0,
      total: Number.isFinite(unitPrice * quantity) ? unitPrice * quantity : 0,
      variant: item.variant && typeof item.variant === "object" ? item.variant : null,
      thumbnail: typeof item.thumbnail === "string" ? item.thumbnail : null,
    }];
  });
}

function projectionListRow(row: PancakeProjectionRow): OrderRow {
  return {
    id: row.external_order_id,
    display_id: row.external_order_id,
    status: row.storefront_status,
    total: row.total_minor,
    currency_code: row.currency_code,
    created_at: row.source_created_at ?? row.created_at,
    item_count: Array.isArray(row.items)
      ? row.items.reduce((sum, item) => sum + (item && typeof item === "object" && !Array.isArray(item) ? Number((item as Record<string, unknown>).quantity ?? 0) : 0), 0)
      : 0,
  };
}

function projectionDetailRow(row: PancakeProjectionRow) {
  const items = projectionItems(row.items);
  return {
    id: row.external_order_id,
    display_id: row.external_order_id,
    status: row.storefront_status,
    total: row.total_minor,
    subtotal: row.subtotal_minor,
    tax_total: row.tax_minor,
    shipping_total: row.shipping_minor,
    discount_total: row.discount_minor,
    currency_code: row.currency_code,
    created_at: row.source_created_at ?? row.created_at,
    updated_at: row.source_updated_at ?? row.updated_at,
    payment_status: row.payment_status,
    payment_collection_state: row.payment_collection_state,
    fulfillment_status: row.fulfillment_status,
    customer_id: null,
    email: row.customer_email,
    metadata: { ...(row.metadata ?? {}), payment_method: row.payment_method, pancake_order_id: row.external_order_id },
    shipping_address: projectionAddress(row.shipping_address),
    items,
    item_count: items.reduce((sum, item) => sum + item.quantity, 0),
    fulfillments: [],
  };
}

function claimsEmail(claims: Awaited<ReturnType<typeof verifyWorkerBearerToken>>): string | null {
  const value = claims?.email;
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
}

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export async function handleCustomerOrdersRequest(
  request: Request,
  database: WorkerDatabaseClient,
  env: OrderReadEnv,
): Promise<Response> {
  if (request.method !== "GET")
    return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(
    request.headers.get("Authorization"),
    { secret: env.JWT_SECRET, supabaseUrl: env.SUPABASE_URL },
  );
  if (!claims) return json({ error: "unauthorized" }, 401);
  const email = claimsEmail(claims);
  const url = new URL(request.url);
  const limit = Math.min(
    100,
    Math.max(
      1,
      Number.parseInt(url.searchParams.get("limit") ?? "20", 10) || 20,
    ),
  );
  const offset = Math.max(
    0,
    Number.parseInt(url.searchParams.get("offset") ?? "0", 10) || 0,
  );
  if (env.DEFAULT_ORGANIZATION_ID?.trim() && email) {
    try {
      const pancake = await database.query<PancakeProjectionRow>(
        `SELECT p.id,p.external_order_id,p.customer_email,p.customer_name,p.customer_phone,p.payment_method,p.payment_status,p.storefront_status,p.fulfillment_status,p.currency_code,p.subtotal_minor,p.shipping_minor,p.discount_minor,p.tax_minor,p.total_minor,p.items,p.shipping_address,p.metadata,p.source_created_at,p.source_updated_at,p.created_at,p.updated_at,
                (SELECT pa.collection_state FROM public.payment_attempts pa
                  WHERE pa.organization_id=p.organization_id AND pa.order_id=p.external_order_id
                    AND pa.payment_method=p.payment_method
                  ORDER BY pa.created_at DESC LIMIT 1) AS payment_collection_state
           FROM public.pancake_order_read_projection p
          WHERE p.organization_id=$1 AND lower(p.customer_email)=lower($2)
          ORDER BY COALESCE(source_created_at,created_at) DESC
          LIMIT $3 OFFSET $4`,
        [env.DEFAULT_ORGANIZATION_ID.trim(), email, limit, Math.min(MAX_ORDER_OFFSET, offset)],
      );
      if (pancake.rows.length) {
        return json({ orders: pancake.rows.map(projectionListRow), limit, offset: Math.min(MAX_ORDER_OFFSET, offset) });
      }
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "42P01")) throw error;
    }
  }
  let result: { rows: OrderRow[] };
  try {
    result = await database.query<OrderRow>(
      `SELECT o.id, o.display_id, o.status,
            COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS total,
            o.currency_code, o.created_at,
            COALESCE(SUM(oi.quantity), 0) AS item_count
     FROM public."order" o
     LEFT JOIN public.order_item oi ON oi.order_id = o.id AND oi.deleted_at IS NULL
     WHERE o.deleted_at IS NULL
       AND (o.customer_id = $1 OR ($2::text IS NOT NULL AND lower(o.email) = $2::text))
     GROUP BY o.id ORDER BY o.created_at DESC LIMIT $3 OFFSET $4`,
      [claims.sub, email, limit, Math.min(MAX_ORDER_OFFSET, offset)],
    );
  } catch (error) {
    // The storefront is currently Pancake-backed; older deployments may no
    // longer have the retired native order tables. Treat that migration state
    // as an empty history instead of exposing a false outage to customers.
    if (error && typeof error === "object" && "code" in error && error.code === "42P01") {
      return json({ orders: [], limit, offset: Math.min(MAX_ORDER_OFFSET, offset) });
    }
    throw error;
  }
  return json({ orders: result.rows, limit, offset: Math.min(MAX_ORDER_OFFSET, offset) });
}

export async function handleCustomerOrderDetailRequest(
  request: Request,
  database: WorkerDatabaseClient,
  env: OrderReadEnv,
  orderId: string,
): Promise<Response> {
  if (request.method !== "GET")
    return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(
    request.headers.get("Authorization"),
    { secret: env.JWT_SECRET, supabaseUrl: env.SUPABASE_URL },
  );
  if (!claims) return json({ error: "unauthorized" }, 401);
  const email = claimsEmail(claims);
  if (!env.DEFAULT_ORGANIZATION_ID?.trim()) return json({ error: "not_found" }, 404);
  try {
    const pancake = await database.query<PancakeProjectionRow>(
      `SELECT p.id,p.external_order_id,p.customer_email,p.customer_name,p.customer_phone,p.payment_method,p.payment_status,p.storefront_status,p.fulfillment_status,p.currency_code,p.subtotal_minor,p.shipping_minor,p.discount_minor,p.tax_minor,p.total_minor,p.items,p.shipping_address,p.metadata,p.source_created_at,p.source_updated_at,p.created_at,p.updated_at,
              (SELECT pa.collection_state FROM public.payment_attempts pa
                WHERE pa.organization_id=p.organization_id AND pa.order_id=p.external_order_id
                  AND pa.payment_method=p.payment_method
                ORDER BY pa.created_at DESC LIMIT 1) AS payment_collection_state
         FROM public.pancake_order_read_projection p
        WHERE p.organization_id=$1 AND p.external_order_id=$2
          AND ($3::text IS NOT NULL AND lower(p.customer_email)=lower($3::text))
        LIMIT 1`,
      [env.DEFAULT_ORGANIZATION_ID.trim(), orderId, email],
    );
    if (pancake.rows[0]) return json({ order: projectionDetailRow(pancake.rows[0]) });
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "42P01")) throw error;
  }
  if (!/^order_[A-Za-z0-9_-]+$/.test(orderId)) return json({ error: "not_found" }, 404);
  const result = await database.query<CustomerOrderDetailRow>(
    `SELECT o.id, o.display_id, o.status,
            COALESCE((SELECT SUM(oi.unit_price * oi.quantity)
              FROM public.order_item oi
             WHERE oi.order_id = o.id AND oi.deleted_at IS NULL), 0) AS total,
            COALESCE((SELECT SUM(oi.unit_price * oi.quantity)
              FROM public.order_item oi
             WHERE oi.order_id = o.id AND oi.deleted_at IS NULL), 0) AS subtotal,
            0::numeric AS tax_total,
            0::numeric AS shipping_total,
            0::numeric AS discount_total,
            o.currency_code, o.created_at,
            o.updated_at,
            COALESCE((SELECT pc.status
                FROM public.order_payment_collection opc
                JOIN public.payment_collection pc ON pc.id = opc.payment_collection_id
               WHERE opc.order_id = o.id AND opc.deleted_at IS NULL AND pc.deleted_at IS NULL
               ORDER BY pc.created_at DESC LIMIT 1), 'pending') AS payment_status,
            NULL::text AS fulfillment_status, o.customer_id,
            o.email, o.metadata,
            CASE WHEN oa.id IS NULL THEN NULL ELSE jsonb_build_object(
              'first_name', oa.first_name, 'last_name', oa.last_name,
              'phone', oa.phone, 'address_1', oa.address_1, 'address_2', oa.address_2,
              'city', oa.city, 'province', oa.province, 'postal_code', oa.postal_code,
              'country_code', oa.country_code
            ) END AS shipping_address,
            COALESCE((SELECT SUM(oi.quantity)
                FROM public.order_item oi
               WHERE oi.order_id = o.id AND oi.deleted_at IS NULL), 0) AS item_count
     FROM public."order" o
     LEFT JOIN public.order_address oa ON oa.id = o.shipping_address_id
     WHERE o.id = $1 AND o.deleted_at IS NULL
       AND (o.customer_id = $2 OR ($3::text IS NOT NULL AND lower(o.email) = $3::text))
     LIMIT 1`,
    [orderId, claims.sub, email],
  );
  const row = result.rows[0];
  if (!row) return json({ error: "not_found" }, 404);

  const items = await database.query<CustomerOrderItemRow>(
    `SELECT oli.id, oli.title, oi.quantity, oi.unit_price,
            oli.variant_sku, oli.thumbnail
       FROM public.order_item oi
       JOIN public.order_line_item oli ON oli.id = oi.item_id AND oli.deleted_at IS NULL
       JOIN public."order" o ON o.id = oi.order_id
      WHERE oi.order_id = $1 AND oi.deleted_at IS NULL AND o.deleted_at IS NULL
      ORDER BY oli.created_at, oli.id`,
    [orderId],
  );
  const normalizedItems = items.rows.map((item) => ({
    id: item.id,
    title: item.title,
    quantity: Number(item.quantity),
    unit_price: Number(item.unit_price),
    total: Number(item.unit_price) * Number(item.quantity),
    variant: item.variant_sku ? { sku: item.variant_sku } : null,
    thumbnail: item.thumbnail,
  }));
  return json({
    order: {
      ...row,
      items: normalizedItems,
      fulfillments: [],
    },
  });
}

export async function handleCustomerReceiptRequest(
  request: Request,
  database: WorkerDatabaseClient,
  env: OrderReadEnv,
  orderId: string,
): Promise<Response> {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const claims = await verifyWorkerBearerToken(request.headers.get("Authorization"), { secret: env.JWT_SECRET, supabaseUrl: env.SUPABASE_URL });
  if (!claims) return json({ error: "unauthorized" }, 401);
  if (!/^order_[A-Za-z0-9_-]+$/.test(orderId)) return json({ error: "not_found" }, 404);
  const email = claimsEmail(claims);
  const result = await database.query<{ id: string; order_id: string; customer_email: string | null; receipt_html: string; sent_at: string | null; created_at: string }>(
    `SELECT r.id, r.order_id, r.customer_email, r.receipt_html, r.sent_at, r.created_at
       FROM public.digital_receipts r
       JOIN public."order" o ON o.id = r.order_id
      WHERE r.order_id = $1 AND o.deleted_at IS NULL
        AND (o.customer_id = $2 OR ($3::text IS NOT NULL AND lower(o.email) = $3::text))
      LIMIT 1`,
    [orderId, claims.sub, email],
  );
  return result.rows[0] ? json({ receipt: result.rows[0] }) : json({ error: "not_found" }, 404);
}
