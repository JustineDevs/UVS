export const PAYMENT_METHODS = ["cod", "gateway"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATES = [
  "created",
  "cod_pending",
  "authorizing",
  "authorized",
  "captured",
  "collected",
  "settled",
  "failed",
  "cancelled",
  "refunded",
] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];

export type LedgerAccount =
  | "customer_receivable"
  | "gateway_clearing"
  | "courier_cash"
  | "merchant_cash"
  | "refunds_payable";

export type PaymentLedgerPosting = {
  debit: LedgerAccount;
  credit: LedgerAccount;
};

export type PaymentIntent = {
  paymentId: string;
  orderId: string;
  method: PaymentMethod;
  state: PaymentState;
  amountMinor: number;
  currency: string;
  clientToken?: string;
  providerReference?: string;
};

export type PaymentInitiationInput = {
  paymentId: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
};

export type PaymentAdapter = {
  method: PaymentMethod;
  initiate(_input: PaymentInitiationInput): Promise<PaymentIntent>;
  capture?(_payment: PaymentIntent): Promise<PaymentIntent>;
  cancel?(_payment: PaymentIntent): Promise<PaymentIntent>;
  refund?(_payment: PaymentIntent, _amountMinor?: number): Promise<PaymentIntent>;
};

export function ledgerPostingForPayment(
  method: PaymentMethod,
  event: "authorize" | "capture" | "collect" | "settle" | "refund",
): PaymentLedgerPosting | null {
  if (event === "authorize") return null;
  if (event === "refund") {
    return { debit: "refunds_payable", credit: method === "cod" ? "merchant_cash" : "gateway_clearing" };
  }
  if (method === "cod") {
    if (event === "collect") return { debit: "courier_cash", credit: "customer_receivable" };
    if (event === "settle") return { debit: "merchant_cash", credit: "courier_cash" };
    return null;
  }
  if (event === "capture") return { debit: "gateway_clearing", credit: "customer_receivable" };
  if (event === "settle") return { debit: "merchant_cash", credit: "gateway_clearing" };
  return null;
}

export type GatewayTransport = {
  createPayment(_input: PaymentInitiationInput): Promise<{
    providerReference: string;
    clientToken?: string;
  }>;
  capturePayment?(_providerReference: string): Promise<void>;
  cancelPayment?(_providerReference: string): Promise<void>;
  refundPayment?(_providerReference: string, _amountMinor: number): Promise<void>;
};

export function createCodPaymentAdapter(): PaymentAdapter {
  return {
    method: "cod",
    async initiate(input) {
      return {
        paymentId: input.paymentId,
        orderId: input.orderId,
        method: "cod",
        state: "cod_pending",
        amountMinor: input.amountMinor,
        currency: input.currency.toUpperCase(),
      };
    },
    async capture(payment) {
      return { ...payment, state: "collected" };
    },
    async cancel(payment) {
      return { ...payment, state: "cancelled" };
    },
  };
}

export function createGatewayPaymentAdapter(
  transport: GatewayTransport,
): PaymentAdapter {
  return {
    method: "gateway",
    async initiate(input) {
      const result = await transport.createPayment(input);
      return {
        paymentId: input.paymentId,
        orderId: input.orderId,
        method: "gateway",
        state: "authorizing",
        amountMinor: input.amountMinor,
        currency: input.currency.toUpperCase(),
        clientToken: result.clientToken,
        providerReference: result.providerReference,
      };
    },
    async capture(payment) {
      if (!payment.providerReference || !transport.capturePayment) {
        throw new Error("gateway_capture_not_supported");
      }
      await transport.capturePayment(payment.providerReference);
      return { ...payment, state: "captured" };
    },
    async cancel(payment) {
      if (!payment.providerReference || !transport.cancelPayment) {
        throw new Error("gateway_cancel_not_supported");
      }
      await transport.cancelPayment(payment.providerReference);
      return { ...payment, state: "cancelled" };
    },
    async refund(payment) {
      if (!payment.providerReference || !transport.refundPayment) {
        throw new Error("gateway_refund_not_supported");
      }
      await transport.refundPayment(payment.providerReference, payment.amountMinor);
      return { ...payment, state: "refunded" };
    },
  };
}

export function createPaymentService(adapters: PaymentAdapter[]) {
  const byMethod = new Map(adapters.map((adapter) => [adapter.method, adapter]));
  return {
    async initiate(method: PaymentMethod, input: PaymentInitiationInput) {
      const adapter = byMethod.get(method);
      if (!adapter) throw new Error(`payment_method_not_configured:${method}`);
      return adapter.initiate(input);
    },
    adapter(method: PaymentMethod) {
      return byMethod.get(method) ?? null;
    },
    async capture(payment: PaymentIntent) {
      const adapter = byMethod.get(payment.method);
      if (!adapter?.capture) throw new Error(`payment_capture_not_configured:${payment.method}`);
      return adapter.capture(payment);
    },
    async cancel(payment: PaymentIntent) {
      const adapter = byMethod.get(payment.method);
      if (!adapter?.cancel) throw new Error(`payment_cancel_not_configured:${payment.method}`);
      return adapter.cancel(payment);
    },
  async refund(payment: PaymentIntent, amountMinor = payment.amountMinor) {
      if (amountMinor <= 0 || amountMinor > payment.amountMinor) throw new Error("invalid_refund_amount");
      const adapter = byMethod.get(payment.method);
      if (!adapter?.refund) throw new Error(`payment_refund_not_configured:${payment.method}`);
      return adapter.refund({ ...payment, amountMinor }, amountMinor);
    },
    async switchMethod(payment: PaymentIntent, method: PaymentMethod, input: PaymentInitiationInput) {
      if (payment.method === method) throw new Error("payment_method_unchanged");
      if (payment.state !== "failed" && payment.state !== "cancelled" && payment.state !== "refunded") {
        const adapter = byMethod.get(payment.method);
        if (!adapter?.cancel) throw new Error(`payment_cancel_not_configured:${payment.method}`);
        await adapter.cancel(payment);
      }
      const nextAdapter = byMethod.get(method);
      if (!nextAdapter) throw new Error(`payment_method_not_configured:${method}`);
      return nextAdapter.initiate(input);
    },
  };
}

export function assertPaymentStateTransition(
  from: PaymentState | null | undefined,
  to: PaymentState,
): void {
  if (!from || from === to) return;
  const allowed: Record<PaymentState, readonly PaymentState[]> = {
    created: ["cod_pending", "authorizing", "failed", "cancelled"],
    cod_pending: ["collected", "cancelled", "failed"],
    authorizing: ["authorized", "captured", "failed", "cancelled"],
    authorized: ["captured", "cancelled", "failed"],
    captured: ["refunded", "settled"],
    collected: ["settled", "refunded"],
    settled: ["refunded"],
    failed: ["authorizing", "cancelled"],
    cancelled: [],
    refunded: [],
  };
  if (!allowed[from].includes(to)) {
    throw new Error(`Invalid payment state transition: ${from} -> ${to}`);
  }
}

export type CodEligibilityInput = {
  amountMinor: number;
  failedDeliveryCount: number;
  serviceable: boolean;
  maxAmountMinor?: number;
  maxFailedDeliveries?: number;
};

export function assessCodEligibility(input: CodEligibilityInput):
  | { eligible: true }
  | { eligible: false; reason: "amount_limit" | "delivery_risk" | "unserviceable" } {
  if (!input.serviceable) return { eligible: false, reason: "unserviceable" };
  if (input.maxAmountMinor != null && input.amountMinor > input.maxAmountMinor) {
    return { eligible: false, reason: "amount_limit" };
  }
  if (
    input.maxFailedDeliveries != null &&
    input.failedDeliveryCount >= input.maxFailedDeliveries
  ) {
    return { eligible: false, reason: "delivery_risk" };
  }
  return { eligible: true };
}
