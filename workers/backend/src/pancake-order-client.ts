import { PancakeApiError } from "./pancake-catalog.ts";
import { CircuitBreaker, CircuitOpenError } from "./circuit-breaker.ts";
import type { PancakePaymentAddress } from "./pancake-payment-attempts.ts";
import { assertExternalMutationAllowed, ExternalMutationBlockedError, sandboxOrderPrefix } from "./external-mutation-safety.ts";

const DEFAULT_BASE = "https://pos.pages.fm/api/v1";
const MAX_RESPONSE_BYTES = 512 * 1024;
const pancakeOrderCircuit = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 30_000 });

export type PancakeOrderAddress = PancakePaymentAddress;

export type PancakeOrderItem = {
  productId: string;
  variationId: string;
  title?: string;
  quantity: number;
  retailPrice: number;
  discountEachProduct: number;
  isDiscountPercent: boolean;
  isBonusProduct: boolean;
  isWholesale: boolean;
  oneTimeProduct: boolean;
};

export type CreatePancakeOrderInput = {
  shopId: string;
  billFullName: string;
  billPhoneNumber: string;
  billEmail: string;
  items: PancakeOrderItem[];
  shippingAddress: PancakeOrderAddress;
  shippingFee: number;
  totalDiscount: number;
  isFreeShipping: boolean;
  status: number;
  cash: number;
  note: string;
  customId: string;
};

export type PancakeOrderEnv = {
  INTERNAL_API_KEY?: string;
  PANCAKE_POS_API_KEY?: string;
  PANCAKE_SHOP_ID?: string;
  STOREFRONT_PUBLIC_URL?: string;
  DEFAULT_ORGANIZATION_ID?: string;
  PANCAKE_ORDER_CREATION_ENABLED?: string;
  PANCAKE_SHIPPING_FEE_MAJOR?: string;
  PANCAKE_SHIPPING_ALLOWED_PROVINCES?: string;
  PANCAKE_SHIPPING_SERVICEABILITY_VERIFIED?: string;
  PAYMENT_COD_ENABLED?: string;
  PAYMENT_QRPH_ENABLED?: string;
  PAYMENT_CARD_ENABLED?: string;
  HITPAY_API_KEY?: string;
  HITPAY_SALT?: string;
  HITPAY_API_BASE_URL?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  APP_ENV?: string;
  UVS_STRESS_ALLOW_EXTERNAL_MUTATION?: string;
  UVS_STRESS_SANDBOX_ORGANIZATION_ID?: string;
  UVS_STRESS_SANDBOX_SHOP_ID?: string;
  UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED?: string;
  UVS_STRESS_SANDBOX_PERMIT?: string;
  UVS_STRESS_SANDBOX_ORDER_SLOT_CLAIMED?: string;
  PANCAKE_POS_API_URL?: string;
  PANCAKE_CATALOG_MAX_STALENESS_SECONDS?: string;
  fetch?: typeof fetch;
};

export type PancakeOrderResult = {
  id: string;
  status: number | null;
  statusName: string | null;
  insertedAt: string | null;
  updatedAt: string | null;
};

type JsonObject = Record<string, unknown>;

function required(value: string, name: string): string {
  const normalized = value.trim();
  if (!normalized) throw new PancakeApiError(`${name}_missing`, 400);
  return normalized;
}

async function responseJson(response: Response): Promise<JsonObject> {
  const body = await response.arrayBuffer();
  if (body.byteLength > MAX_RESPONSE_BYTES)
    throw new PancakeApiError("pancake_response_too_large", 502);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new PancakeApiError("pancake_invalid_response", 502);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
    throw new PancakeApiError("pancake_invalid_response", 502);
  return parsed as JsonObject;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function integer(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value)
    ? value
    : null;
}

function result(body: JsonObject): PancakeOrderResult {
  const id =
    [body.id, body.order_id, body.orderId]
      .find((value) => text(String(value ?? "")))
      ?.toString()
      .trim() ?? "";
  if (!id) throw new PancakeApiError("pancake_response_missing_order", 502);
  return {
    id,
    status: integer(body.status),
    statusName: text(body.status_name ?? body.statusName),
    insertedAt: text(body.inserted_at ?? body.insertedAt),
    updatedAt: text(body.updated_at ?? body.updatedAt),
  };
}

/**
 * Thin external adapter for Pancake order creation.
 * Checkout orchestration stays in pancake-order.ts; this boundary owns only
 * provider payload mapping, transport policy, and response normalization.
 */
export async function createPancakeOrder(
  env: PancakeOrderEnv,
  input: CreatePancakeOrderInput,
): Promise<PancakeOrderResult> {
  try {
    assertExternalMutationAllowed(env, "pancake");
  } catch (error) {
    if (error instanceof ExternalMutationBlockedError) throw new PancakeApiError(error.code, 403);
    throw error;
  }
  const configuredShop = env.PANCAKE_SHOP_ID?.trim();
  if (!configuredShop) throw new PancakeApiError("pancake_shop_not_configured", 503);
  if (input.shopId.trim() !== configuredShop) throw new PancakeApiError("pancake_shop_not_allowed", 403);
  const apiKey = required(env.PANCAKE_POS_API_KEY ?? "", "pancake_api_key");
  const shopId = required(input.shopId, "pancake_shop_id");
  if (!input.items.length)
    throw new PancakeApiError("pancake_order_items_missing", 400);
  if (!input.items.every((item) => item.quantity > 0 && Number.isSafeInteger(item.quantity))) {
    throw new PancakeApiError("pancake_order_quantity_invalid", 400);
  }

  const base = env.PANCAKE_POS_API_URL?.trim() || DEFAULT_BASE;
  const url = new URL(`${base.replace(/\/$/u, "")}/shops/${encodeURIComponent(shopId)}/orders`);
  url.searchParams.set("api_key", apiKey);
  const body = {
    shop_id: shopId,
    bill_full_name: required(input.billFullName, "pancake_bill_full_name"),
    bill_phone_number: required(input.billPhoneNumber, "pancake_bill_phone_number"),
    bill_email: required(input.billEmail, "pancake_bill_email"),
    items: input.items.map((item) => ({
      product_id: required(item.productId, "pancake_product_id"),
      variation_id: required(item.variationId, "pancake_variation_id"),
      quantity: item.quantity,
      discount_each_product: item.discountEachProduct,
      is_discount_percent: item.isDiscountPercent,
      is_bonus_product: item.isBonusProduct,
      is_wholesale: item.isWholesale,
      one_time_product: item.oneTimeProduct,
      variation_info: { retail_price: item.retailPrice },
    })),
    shipping_address: {
      address: required(input.shippingAddress.address, "pancake_shipping_address"),
      full_name: required(input.shippingAddress.fullName, "pancake_shipping_full_name"),
      phone_number: required(input.shippingAddress.phoneNumber, "pancake_shipping_phone_number"),
      province: required(input.shippingAddress.province, "pancake_shipping_province"),
      district: required(input.shippingAddress.district, "pancake_shipping_district"),
      commune: required(input.shippingAddress.commune, "pancake_shipping_commune"),
      post_code: required(input.shippingAddress.postCode, "pancake_shipping_post_code"),
      country_code: required(input.shippingAddress.countryCode, "pancake_shipping_country_code"),
    },
    shipping_fee: input.shippingFee,
    total_discount: input.totalDiscount,
    is_free_shipping: input.isFreeShipping,
    status: input.status,
    cash: input.cash,
    note: input.note,
    custom_id: required(input.customId, "pancake_custom_id"),
  };
  const sandboxPrefix = sandboxOrderPrefix(env);
  if (sandboxPrefix && !body.custom_id.startsWith(sandboxPrefix)) {
    throw new PancakeApiError("pancake_sandbox_order_prefix_invalid", 403);
  }
  if (sandboxPrefix && env.UVS_STRESS_SANDBOX_ORDER_SLOT_CLAIMED !== "1") {
    throw new PancakeApiError("pancake_sandbox_order_slot_not_claimed", 403);
  }

  let response: Response;
  try {
    response = await pancakeOrderCircuit.execute(
      async () => {
        const upstream = await (env.fetch ?? fetch)(url, {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify(body),
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        });
        const retryable = upstream.status === 429 || upstream.status >= 500;
        if (retryable) {
          await upstream.body?.cancel();
          throw new PancakeApiError("pancake_order_retryable", upstream.status, true);
        }
        return upstream;
      },
      (error) => error instanceof PancakeApiError ? error.transient : true,
    );
  } catch (error) {
    if (error instanceof CircuitOpenError) throw new PancakeApiError("pancake_order_circuit_open", 503, true);
    if (error instanceof PancakeApiError) throw error;
    throw new PancakeApiError("pancake_order_unavailable", 503, true);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new PancakeApiError("pancake_order_rejected", response.status, false);
  }
  return result(await responseJson(response));
}
