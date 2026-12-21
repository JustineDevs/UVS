import { verifyWorkerBearerToken } from "./auth.ts";
import { getHitPayPaymentRequest } from "./hitpay.ts";

export type StressCommerceEnv = {
  APP_ENV?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  JWT_SECRET?: string;
  SUPABASE_URL?: string;
  STOREFRONT_PUBLIC_URL?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  HITPAY_API_KEY?: string;
  HITPAY_API_BASE_URL?: string;
  fetch?: typeof fetch;
};

export type SimulatedOrderItem = {
  id: string;
  title: string;
  quantity: number;
  unit_price: number;
  thumbnail: string | null;
};

export type SimulatedOrder = {
  id: string;
  capabilityId: string;
  idempotencyKey: string;
  requestHash: string;
  email: string;
  fullName: string;
  phone: string;
  customerEmailHash: string;
  storeId: string;
  shippingAddress: Record<string, unknown>;
  items: SimulatedOrderItem[];
  total: number;
  currency: string;
  paymentMethod: "cod" | "gateway";
  paymentRequestId: string | null;
  paymentStatus: "pending" | "completed" | "failed";
  status: "pending_payment" | "paid" | "cancelled";
  createdAt: string;
  updatedAt: string;
};

const ordersById = new Map<string, SimulatedOrder>();
const orderIdsByKey = new Map<string, string>();

export function resetSimulatedCommerce(): void {
  ordersById.clear();
  orderIdsByKey.clear();
}

export function isLocalSimulatedCommerce(env: StressCommerceEnv): boolean {
  return (
    env.UVS_E2E_LOCAL === "1" && env.UVS_STRESS_PROFILE === "local-simulated"
  );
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

function safeId(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) || "run";
}

function getSimulatedOrder(orderId: string): SimulatedOrder | null {
  return (
    ordersById.get(orderId) ??
    [...ordersById.values()].find((order) => order.id === orderId) ??
    null
  );
}

async function customerEmail(
  request: Request,
  env: StressCommerceEnv,
): Promise<string | null> {
  // The local simulated profile deliberately bypasses Supabase browser auth.
  // Keep its identity bridge explicit and impossible to enable outside the
  // local-only simulation profile.
  if (
    isLocalSimulatedCommerce(env) &&
    request.headers.get("Authorization") === "Bearer local-e2e"
  ) {
    return "e2e-test@example.com";
  }
  const claims = await verifyWorkerBearerToken(
    request.headers.get("Authorization"),
    {
      secret: env.JWT_SECRET,
      supabaseUrl: env.SUPABASE_URL,
    },
  );
  const email = claims?.email;
  return typeof email === "string" && email.includes("@")
    ? email.trim().toLowerCase()
    : null;
}

export function createSimulatedOrder(input: {
  idempotencyKey: string;
  requestHash: string;
  email: string;
  fullName: string;
  phone: string;
  customerEmailHash: string;
  storeId: string;
  shippingAddress: Record<string, unknown>;
  items: SimulatedOrderItem[];
  total: number;
  currency?: string;
  paymentMethod?: "cod" | "gateway";
}): { order: SimulatedOrder | null; conflict: boolean } {
  const existingId = orderIdsByKey.get(input.idempotencyKey);
  if (existingId) {
    const existing = ordersById.get(existingId);
    if (!existing) return { order: null, conflict: true };
    return {
      order: existing.requestHash === input.requestHash ? existing : null,
      conflict: existing.requestHash !== input.requestHash,
    };
  }

  const suffix = safeId(input.idempotencyKey);
  const id = `stress_${suffix}_${ordersById.size + 1}`;
  const now = new Date().toISOString();
  const order: SimulatedOrder = {
    id,
    capabilityId: `order_pancake_${input.storeId}_${id}`,
    idempotencyKey: input.idempotencyKey,
    requestHash: input.requestHash,
    email: input.email,
    fullName: input.fullName,
    phone: input.phone,
    customerEmailHash: input.customerEmailHash,
    storeId: input.storeId,
    shippingAddress: { ...input.shippingAddress },
    items: input.items.map((item) => ({ ...item })),
    total: input.total,
    currency: input.currency ?? "PHP",
    paymentMethod: input.paymentMethod ?? "cod",
    paymentRequestId: null,
    paymentStatus: "pending",
    status: "pending_payment",
    createdAt: now,
    updatedAt: now,
  };
  ordersById.set(order.capabilityId, order);
  orderIdsByKey.set(input.idempotencyKey, order.capabilityId);
  return { order, conflict: false };
}

function simulatedOrderRow(order: SimulatedOrder) {
  return {
    id: order.capabilityId,
    display_id: order.id,
    status: order.status,
    total: Math.round(order.total * 100),
    currency_code: order.currency,
    created_at: order.createdAt,
    item_count: order.items.reduce((count, item) => count + item.quantity, 0),
  };
}

async function reconcileSimulatedGatewayPayment(order: SimulatedOrder, env: StressCommerceEnv): Promise<void> {
  if (order.paymentMethod !== "gateway" || !order.paymentRequestId || order.paymentStatus === "completed") return;
  // Synthetic gateway IDs are only local test state. Never resolve them against
  // HitPay: a local stress run must remain provider-free even when a caller
  // requests the order detail repeatedly.
  if (isLocalSimulatedCommerce(env)) return;
  try {
    const status = await getHitPayPaymentRequest(env, order.paymentRequestId);
    const amountMatches = Math.round(Number(status.amount) * 100) === Math.round(order.total * 100);
    const referenceMatches = status.reference_number === order.id;
    if (amountMatches && referenceMatches && ["completed", "succeeded"].includes(status.status)) {
      order.paymentStatus = "completed";
      order.status = "paid";
      order.updatedAt = new Date().toISOString();
    } else if (["failed", "cancelled", "canceled"].includes(status.status)) {
      order.paymentStatus = "failed";
      order.status = "cancelled";
      order.updatedAt = new Date().toISOString();
    }
  } catch {
    // The webhook remains authoritative in production. A transient lookup
    // failure must not change the displayed payment state.
  }
}

async function simulatedOrderDetail(order: SimulatedOrder, env: StressCommerceEnv) {
  await reconcileSimulatedGatewayPayment(order, env);
  return {
    ...simulatedOrderRow(order),
    customer_id: null,
    email: order.email,
    subtotal: Math.round(order.total * 100),
    tax_total: 0,
    shipping_total: 0,
    discount_total: 0,
    updated_at: order.updatedAt,
    payment_status: order.paymentStatus,
    fulfillment_status: "pending",
    metadata: {
      local_simulation: true,
      payment_method: order.paymentMethod,
      payment_provider: order.paymentMethod === "gateway" ? "hitpay" : "cod",
      ...(order.paymentMethod === "gateway"
        ? { gateway_payment_status: order.paymentStatus }
        : { cod_payment_status: "pending" }),
    },
    shipping_address: order.shippingAddress,
    items: order.items.map((item) => ({
      id: item.id,
      title: item.title,
      quantity: item.quantity,
      unit_price: Math.round(item.unit_price * 100),
      total: Math.round(item.unit_price * item.quantity * 100),
      variant: null,
      thumbnail: item.thumbnail,
    })),
    fulfillments: [],
  };
}

export async function handleSimulatedCustomerOrdersRequest(
  request: Request,
  env: StressCommerceEnv,
): Promise<Response> {
  if (!isLocalSimulatedCommerce(env)) return json({ error: "not_found" }, 404);
  if (request.method !== "GET")
    return json({ error: "method_not_allowed" }, 405);
  const email = await customerEmail(request, env);
  if (!email) return json({ error: "unauthorized" }, 401);
  const orders = [...ordersById.values()]
    .filter((order) => order.email.trim().toLowerCase() === email)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map(simulatedOrderRow);
  return json({ orders, limit: orders.length, offset: 0 });
}

export async function handleSimulatedCustomerOrderDetailRequest(
  request: Request,
  env: StressCommerceEnv,
  orderId: string,
): Promise<Response> {
  if (!isLocalSimulatedCommerce(env)) return json({ error: "not_found" }, 404);
  if (request.method !== "GET")
    return json({ error: "method_not_allowed" }, 405);
  const email = await customerEmail(request, env);
  if (!email) return json({ error: "unauthorized" }, 401);
  const order = getSimulatedOrder(decodeURIComponent(orderId));
  if (!order || order.email.trim().toLowerCase() !== email) {
    return json({ error: "not_found" }, 404);
  }
  return json({ order: await simulatedOrderDetail(order, env) });
}

export function cancelSimulatedOrder(orderId: string): SimulatedOrder | null {
  const order =
    ordersById.get(orderId) ??
    [...ordersById.values()].find((candidate) => candidate.id === orderId);
  if (!order) return null;
  if (order.status === "cancelled") return order;
  order.status = "cancelled";
  order.updatedAt = new Date().toISOString();
  return order;
}

export function handleSimulatedOrderCancelRequest(
  request: Request,
  orderId: string,
  env: StressCommerceEnv,
): Response {
  if (!isLocalSimulatedCommerce(env)) return json({ error: "not_found" }, 404);
  if (request.method !== "POST")
    return json({ error: "method_not_allowed" }, 405);
  const order = cancelSimulatedOrder(decodeURIComponent(orderId));
  if (!order) return json({ error: "not_found" }, 404);
  return json({
    orderId: order.id,
    status: order.status,
    updatedAt: order.updatedAt,
  });
}

/**
 * Local simulation cancellation must also close the persisted gateway attempt.
 * Keeping this separate from the in-memory mutation makes the route usable by
 * unit tests without a database while letting the Worker route enforce the
 * same terminal-state invariant in an end-to-end run.
 */
export async function persistSimulatedOrderCancellation(
  database: { query<T extends Record<string, unknown>>(_sql: string, _values?: readonly unknown[]): Promise<{ rows: T[]; rowCount: number | null }> },
  organizationId: string,
  orderId: string,
): Promise<void> {
  await database.query(
    `UPDATE public.payment_attempts
        SET status='cancelled',checkout_state='cancelled',collection_state='cancelled',
            finalized_at=COALESCE(finalized_at, now()),updated_at=now()
      WHERE organization_id=$1 AND order_id=$2 AND payment_method='gateway'
        AND collection_state NOT IN ('settled','refunded','cancelled','failed')`,
    [organizationId, orderId],
  );
}

export function simulatedOrderResponse(
  order: SimulatedOrder,
): Record<string, unknown> {
  return {
    id: order.id,
    status: order.status === "cancelled" ? 5 : 0,
    statusName: order.status,
    totalMinor: Math.round(order.total * 100),
    insertedAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}
