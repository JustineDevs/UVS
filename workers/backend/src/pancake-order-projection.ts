import type { WorkerDatabaseClient } from "./database.ts";

export type PancakeOrderProjectionStatus = {
  storefrontStatus: "pending_payment" | "paid" | "ready_to_ship" | "shipped" | "delivered" | "cancelled";
  paymentStatus: "pending" | "paid" | "failed";
  fulfillmentStatus: "pending" | "ready_to_ship" | "shipped" | "delivered" | "cancelled";
};

/** Pancake status values are the POS lifecycle; this is the storefront translation. */
export function mapPancakeOrderStatus(
  status: number | null | undefined,
  paymentMethod = "cod",
): PancakeOrderProjectionStatus {
  if ([4, 15, 5, 6, 7].includes(status ?? -1)) {
    return { storefrontStatus: "cancelled", paymentStatus: "failed", fulfillmentStatus: "cancelled" };
  }
  if ([3, 16].includes(status ?? -1)) {
    return { storefrontStatus: "delivered", paymentStatus: paymentMethod === "cod" ? "paid" : "paid", fulfillmentStatus: "delivered" };
  }
  if (status === 2) {
    return { storefrontStatus: "shipped", paymentStatus: paymentMethod === "cod" ? "pending" : "paid", fulfillmentStatus: "shipped" };
  }
  if ([8, 9].includes(status ?? -1)) {
    return { storefrontStatus: "ready_to_ship", paymentStatus: paymentMethod === "cod" ? "pending" : "paid", fulfillmentStatus: "ready_to_ship" };
  }
  if ([1, 20].includes(status ?? -1)) {
    return {
      storefrontStatus: "paid",
      paymentStatus: paymentMethod === "cod" ? "pending" : "paid",
      fulfillmentStatus: "pending",
    };
  }
  return { storefrontStatus: "pending_payment", paymentStatus: "pending", fulfillmentStatus: "pending" };
}

function minorAmount(value: number, currencyCode: string): number {
  const zeroDecimal = new Set(["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"]);
  const multiplier = zeroDecimal.has(currencyCode.toUpperCase()) ? 1 : 100;
  return Math.round(value * multiplier);
}

export type PancakeOrderProjectionInput = {
  organizationId: string;
  shopId: string;
  externalOrderId: string;
  idempotencyKey: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: "cod" | "gateway";
  pancakeStatus: number | null;
  pancakeStatusName: string | null;
  currencyCode: string;
  items: Array<{ id: string; title: string; quantity: number; unitPrice: number; sku?: string | null; thumbnail?: string | null }>;
  shippingAddress: Record<string, unknown>;
  shippingFee: number;
  totalDiscount: number;
  metadata?: Record<string, unknown>;
  rawPayload?: Record<string, unknown>;
  sourceCreatedAt?: string | null;
  sourceUpdatedAt?: string | null;
};

export async function persistPancakeOrderProjection(
  database: Pick<WorkerDatabaseClient, "query">,
  input: PancakeOrderProjectionInput,
): Promise<void> {
  const currencyCode = input.currencyCode.toUpperCase();
  const subtotal = input.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const state = mapPancakeOrderStatus(input.pancakeStatus, input.paymentMethod);
  const items = input.items.map((item) => ({
    id: item.id,
    title: item.title,
    quantity: item.quantity,
    unit_price: minorAmount(item.unitPrice, currencyCode),
    total: minorAmount(item.unitPrice * item.quantity, currencyCode),
    variant: item.sku ? { sku: item.sku } : null,
    thumbnail: item.thumbnail ?? null,
  }));
  await database.query(
    `INSERT INTO public.pancake_order_read_projection
      (organization_id,shop_id,external_order_id,idempotency_key,customer_email,customer_name,customer_phone,payment_method,payment_status,pancake_status,pancake_status_name,storefront_status,fulfillment_status,currency_code,subtotal_minor,shipping_minor,discount_minor,tax_minor,total_minor,items,shipping_address,metadata,raw_payload,source_created_at,source_updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,0,$18,$19::jsonb,$20::jsonb,$21::jsonb,$22::jsonb,$23,$24)
     ON CONFLICT (organization_id, external_order_id) DO UPDATE SET
       pancake_status=EXCLUDED.pancake_status,pancake_status_name=EXCLUDED.pancake_status_name,
       storefront_status=EXCLUDED.storefront_status,payment_status=EXCLUDED.payment_status,
       fulfillment_status=EXCLUDED.fulfillment_status,source_updated_at=EXCLUDED.source_updated_at,
       raw_payload=EXCLUDED.raw_payload,updated_at=now()
     WHERE public.pancake_order_read_projection.source_updated_at IS NULL
        OR (EXCLUDED.source_updated_at IS NOT NULL
            AND EXCLUDED.source_updated_at >= public.pancake_order_read_projection.source_updated_at)`,
    [input.organizationId, input.shopId, input.externalOrderId, input.idempotencyKey, input.customerEmail.toLowerCase(), input.customerName, input.customerPhone, input.paymentMethod, state.paymentStatus, input.pancakeStatus, input.pancakeStatusName, state.storefrontStatus, state.fulfillmentStatus, currencyCode, minorAmount(subtotal, currencyCode), minorAmount(input.shippingFee, currencyCode), minorAmount(input.totalDiscount, currencyCode), minorAmount(subtotal + input.shippingFee - input.totalDiscount, currencyCode), JSON.stringify(items), JSON.stringify(input.shippingAddress), JSON.stringify(input.metadata ?? { payment_method: input.paymentMethod }), JSON.stringify(input.rawPayload ?? {}), input.sourceCreatedAt ?? null, input.sourceUpdatedAt ?? null],
  );
}
