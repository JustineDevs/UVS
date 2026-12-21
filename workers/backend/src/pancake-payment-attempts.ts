import type { WorkerDatabaseClient } from "./database.ts";
import {
  createHitPayPaymentRequest,
  type HitPayAddress,
  type HitPayPaymentMethod,
  type HitPayPaymentRequest,
} from "./hitpay.ts";
import { isLocalSimulatedCommerce } from "./stress-commerce.ts";
import { assertExternalMutationAllowed, hasClaimedSandboxMutationOrderSlot } from "./external-mutation-safety.ts";

export type PancakePaymentAddress = {
  address: string;
  fullName: string;
  phoneNumber: string;
  province: string;
  district: string;
  commune: string;
  postCode: string;
  countryCode: string;
};

export type PancakePaymentEnv = {
  HITPAY_API_KEY?: string;
  HITPAY_SALT?: string;
  HITPAY_API_BASE_URL?: string;
  STOREFRONT_PUBLIC_URL?: string;
  UVS_E2E_LOCAL?: string;
  UVS_STRESS_PROFILE?: string;
  APP_ENV?: string;
  UVS_STRESS_ALLOW_EXTERNAL_MUTATION?: string;
  UVS_STRESS_SANDBOX_ORGANIZATION_ID?: string;
  UVS_STRESS_SANDBOX_SHOP_ID?: string;
  UVS_STRESS_LOGISTICS_SANDBOX_VERIFIED?: string;
  UVS_STRESS_SANDBOX_PERMIT?: string;
  UVS_STRESS_SANDBOX_ORDER_SLOT_CLAIMED?: string;
  fetch?: typeof fetch;
};

type PaymentAttemptDatabase = Pick<WorkerDatabaseClient, "query">;

type CodPaymentAttemptInput = {
  organizationId: string;
  orderId: string;
  correlationId: string;
  idempotencyKey: string;
  amountMinor: number;
  currency: string;
  providerPayload: Record<string, unknown>;
};

type GatewayPaymentAttemptInput = {
  organizationId: string;
  orderId: string;
  correlationId: string;
  idempotencyKey: string;
  amountMinor: number;
  currency: string;
  paymentRequest?: HitPayPaymentRequest;
  name: string;
  email: string;
  phone: string;
  shippingAddress: PancakePaymentAddress;
};

type GatewayCheckoutInput = Omit<GatewayPaymentAttemptInput, "paymentRequest"> & {
  paymentMethod: HitPayPaymentMethod;
};

export async function recordCodPaymentAttempt(
  database: PaymentAttemptDatabase,
  input: CodPaymentAttemptInput,
): Promise<void> {
  await database.query(
    `INSERT INTO public.payment_attempts
      (organization_id, correlation_id, cart_id, order_id, provider, payment_method,
       amount_minor, currency, status, checkout_state, collection_state, risk_state,
       idempotency_key, provider_payload)
     VALUES ($1,$2::uuid,$3,$4,'cod','cod',$5,$6,'awaiting_completion',
       'awaiting_completion','cod_pending','passed',$7,$8::jsonb)
     ON CONFLICT (correlation_id) DO UPDATE SET
       order_id=EXCLUDED.order_id,
       amount_minor=EXCLUDED.amount_minor,
       currency=EXCLUDED.currency,
       updated_at=now()`,
    [
      input.organizationId,
      input.correlationId,
      `pancake:${input.idempotencyKey}`,
      input.orderId,
      input.amountMinor,
      input.currency.toUpperCase(),
      input.idempotencyKey,
      JSON.stringify(input.providerPayload),
    ],
  );
}

async function recordGatewayPaymentAttempt(
  database: PaymentAttemptDatabase,
  input: GatewayPaymentAttemptInput,
): Promise<void> {
  await database.query(
    `INSERT INTO public.payment_attempts
      (organization_id, correlation_id, cart_id, order_id, provider, provider_payment_id, payment_method,
       amount_minor, currency, status, checkout_state, collection_state, risk_state,
       idempotency_key, provider_payload)
     VALUES ($1,$2::uuid,$3,$4,'hitpay',$5,'gateway',$6,$7,'awaiting_completion',
       'authorizing','authorizing','passed',$8,$9::jsonb)
     ON CONFLICT (correlation_id) DO UPDATE SET
       order_id=EXCLUDED.order_id,
       provider='hitpay',
       provider_payment_id=EXCLUDED.provider_payment_id,
       amount_minor=EXCLUDED.amount_minor,
       currency=EXCLUDED.currency,
       provider_payload=EXCLUDED.provider_payload,
       updated_at=now()`,
    [
      input.organizationId,
      input.correlationId,
      `pancake:${input.idempotencyKey}`,
      input.orderId,
      input.paymentRequest?.id ?? null,
      input.amountMinor,
      input.currency.toUpperCase(),
      input.idempotencyKey,
      JSON.stringify({
        ...(input.paymentRequest ? {
          provider_reference: input.paymentRequest.id,
          checkout_url: input.paymentRequest.url,
        } : {}),
        payment_reference: input.orderId,
        provider: "hitpay",
        customer: {
          name: input.name,
          email: input.email,
          phone: input.phone,
          address: input.shippingAddress,
        },
      }),
    ],
  );
}

async function markGatewayPaymentAttemptFailed(
  database: PaymentAttemptDatabase,
  correlationId: string,
  error: unknown,
): Promise<void> {
  await database.query(
    `UPDATE public.payment_attempts
        SET status='failed', checkout_state='failed', collection_state='failed',
            last_error=$2, finalized_at=now(), updated_at=now()
      WHERE correlation_id=$1::uuid AND payment_method='gateway'`,
    [
      correlationId,
      (error instanceof Error ? error.message : "hitpay_payment_request_failed").slice(0, 2_000),
    ],
  );
}

function toHitPayAddress(address: PancakePaymentAddress): HitPayAddress {
  return {
    line1: address.address,
    city: address.commune,
    state: address.province,
    country: address.countryCode.toUpperCase(),
    postal_code: address.postCode,
  };
}

/** Reuses a persisted HitPay request before creating a new provider request. */
export async function createGatewayCheckout(
  env: PancakePaymentEnv,
  database: PaymentAttemptDatabase,
  input: GatewayCheckoutInput,
): Promise<HitPayPaymentRequest> {
  const simulated = isLocalSimulatedCommerce(env);
  if (!simulated) assertExternalMutationAllowed(env, "hitpay");
  const existing = await database.query<{
    provider_payment_id: string | null;
    provider_payload: Record<string, unknown> | null;
  }>(
    `SELECT provider_payment_id, provider_payload
       FROM public.payment_attempts
      WHERE organization_id=$1
        AND idempotency_key=$2
        AND provider='hitpay'
        AND payment_method='gateway'
      ORDER BY created_at DESC
      LIMIT 1`,
    [input.organizationId, input.idempotencyKey],
  );
  const existingRow = existing.rows[0];
  const existingUrl = typeof existingRow?.provider_payload?.checkout_url === "string"
    ? existingRow.provider_payload.checkout_url.trim()
    : "";
  if (existingRow?.provider_payment_id && existingUrl) {
    return {
      id: existingRow.provider_payment_id,
      url: existingUrl,
      amount: String(input.amountMinor / 100),
      currency: input.currency.toUpperCase(),
      reference_number: input.orderId,
      status: "pending",
    };
  }

  if (!simulated && !(await hasClaimedSandboxMutationOrderSlot(database, env))) {
    throw new Error("sandbox_order_slot_not_claimed");
  }

  await recordGatewayPaymentAttempt(database, input);
  if (simulated) {
    const paymentRequest: HitPayPaymentRequest = {
      id: `local-hitpay-${input.orderId}`,
      url: `${(env.STOREFRONT_PUBLIC_URL ?? "http://127.0.0.1:3000").replace(/\/$/u, "")}/checkout?localPayment=1&order=${encodeURIComponent(input.orderId)}`,
      amount: (input.amountMinor / 100).toFixed(2),
      currency: input.currency.toUpperCase(),
      reference_number: input.orderId,
      status: "pending",
    };
    await recordGatewayPaymentAttempt(database, { ...input, paymentRequest });
    return paymentRequest;
  }

  try {
    const paymentRequest = await createHitPayPaymentRequest(env, {
      amountMinor: input.amountMinor,
      currency: input.currency,
      referenceNumber: input.orderId,
      email: input.email,
      name: input.name,
      phone: input.phone,
      address: toHitPayAddress(input.shippingAddress),
      purpose: `Universal Music Store order ${input.orderId}`,
      orderId: input.orderId,
      paymentMethods: [input.paymentMethod],
    });
    await recordGatewayPaymentAttempt(database, { ...input, paymentRequest });
    return paymentRequest;
  } catch (error) {
    await markGatewayPaymentAttemptFailed(database, input.correlationId, error);
    throw error;
  }
}
