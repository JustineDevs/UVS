"use client";

import Link from "next/link";
import type { StorefrontShippingAddress } from "@universal-music-store/validation";
import type { CheckoutTotalsPreview } from "@/lib/checkout-worker";
import {
  PaymentMethodCards,
  type CheckoutPaymentMethod,
} from "@/components/PaymentMethodCards";
import { normalizeCurrencyCode } from "@/lib/catalog-money";
import {
  checkoutDeliveryEstimate,
} from "./checkout-state";

type CheckoutOrderSummaryProps = {
  quote: CheckoutTotalsPreview | null;
  localTotal: number;
  deliveryAddress: StorefrontShippingAddress | null;
  paymentMethod: CheckoutPaymentMethod;
  onPaymentMethodChange: (_method: CheckoutPaymentMethod) => void;
  termsAccepted: boolean;
  onTermsAcceptedChange: (_accepted: boolean) => void;
  loading: boolean;
  addressReady: boolean;
  linesLength: number;
  error: string | null;
  onSubmit: () => void;
};

function money(value: number, currency: string): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: normalizeCurrencyCode(currency),
  }).format(value);
}

function CheckoutDeliveryEstimate({
  quote,
  deliveryAddress,
}: Pick<CheckoutOrderSummaryProps, "quote" | "deliveryAddress">) {
  const shippingLabel = quote?.shippingOptions?.find(
    (option) => option.id === quote.appliedShippingOptionId,
  )?.label ?? "Delivery";

  return (
    <div className="mt-4 border-t border-outline-variant/20 pt-3 text-xs">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-primary">{shippingLabel}</span>
        <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
          Delivery estimate
        </span>
      </div>
      <p className="mt-1 leading-5 text-on-surface-variant">
        {checkoutDeliveryEstimate(deliveryAddress)}
      </p>
    </div>
  );
}

function CheckoutTotals({
  quote,
  localTotal,
}: Pick<CheckoutOrderSummaryProps, "quote" | "localTotal">) {
  const currency = quote?.currencyCode ?? "PHP";

  return (
    <dl className="mt-5 space-y-3 text-sm">
      <div className="flex justify-between">
        <dt>Subtotal</dt>
        <dd>{money(quote?.subtotal ?? localTotal, currency)}</dd>
      </div>
      <div className="flex justify-between">
        <dt>Shipping</dt>
        <dd>{money(quote?.shippingTotal ?? 0, currency)}</dd>
      </div>
      <div className="flex justify-between border-t border-outline-variant/20 pt-3 text-lg font-bold">
        <dt>Total</dt>
        <dd>{money(quote?.total ?? localTotal, currency)}</dd>
      </div>
    </dl>
  );
}

function CheckoutTerms({
  accepted,
  onChange,
}: {
  accepted: boolean;
  onChange: (_accepted: boolean) => void;
}) {
  return (
    <label className="mt-6 flex gap-3 text-sm">
      <input
        checked={accepted}
        data-testid="checkout-terms-checkbox"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span>
        I agree to the{" "}
        <Link className="underline" href="/terms">
          Terms
        </Link>{" "}
        and{" "}
        <Link className="underline" href="/privacy">
          Privacy Policy
        </Link>
        .
      </span>
    </label>
  );
}

function CheckoutSubmit({
  paymentMethod,
  quote,
  loading,
  addressReady,
  linesLength,
  termsAccepted,
  onSubmit,
}: Pick<
  CheckoutOrderSummaryProps,
  | "paymentMethod"
  | "quote"
  | "loading"
  | "addressReady"
  | "linesLength"
  | "termsAccepted"
  | "onSubmit"
>) {
  const canSubmit =
    !loading &&
    ["cod", "card", "qrph"].includes(paymentMethod) &&
    Boolean(linesLength) &&
    Boolean(quote) &&
    termsAccepted &&
    addressReady;
  const amount = quote ? ` (${money(quote.total, quote.currencyCode)})` : "";
  const label = loading
    ? "Placing order…"
    : paymentMethod !== "cod"
      ? `Continue to secure payment${amount}`
      : `Place order${amount}`;

  return (
    <button
      className="mt-6 w-full rounded bg-primary px-5 py-3 text-sm font-bold text-on-primary disabled:cursor-not-allowed disabled:opacity-40"
      data-testid="checkout-submit-pay"
      disabled={!canSubmit}
      onClick={onSubmit}
      type="button"
    >
      {label}
    </button>
  );
}

export function CheckoutOrderSummary({
  quote,
  localTotal,
  deliveryAddress,
  paymentMethod,
  onPaymentMethodChange,
  termsAccepted,
  onTermsAcceptedChange,
  loading,
  addressReady,
  linesLength,
  error,
  onSubmit,
}: CheckoutOrderSummaryProps): React.ReactElement {
  return (
    <>
      <h2 className="font-headline text-xl font-bold text-primary">
        Order summary
      </h2>
      <PaymentMethodCards
        value={paymentMethod}
        onChange={onPaymentMethodChange}
        enabled={quote?.paymentMethods}
      />
      <CheckoutDeliveryEstimate quote={quote} deliveryAddress={deliveryAddress} />
      <CheckoutTotals quote={quote} localTotal={localTotal} />
      <CheckoutTerms
        accepted={termsAccepted}
        onChange={onTermsAcceptedChange}
      />
      <CheckoutSubmit
        paymentMethod={paymentMethod}
        quote={quote}
        loading={loading}
        addressReady={addressReady}
        linesLength={linesLength}
        termsAccepted={termsAccepted}
        onSubmit={onSubmit}
      />
      {error ? (
        <p className="mt-4 text-sm text-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
