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
      <div className="mt-4 border-t border-outline-variant/20 pt-3 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold text-primary">
            {quote?.shippingOptions?.find(
              (option) => option.id === quote.appliedShippingOptionId,
            )?.label ?? "Delivery"}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
            Delivery estimate
          </span>
        </div>
        <p className="mt-1 leading-5 text-on-surface-variant">
          {checkoutDeliveryEstimate(deliveryAddress)}
        </p>
      </div>
      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd>
            {money(quote?.subtotal ?? localTotal, quote?.currencyCode ?? "PHP")}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt>Shipping</dt>
          <dd>
            {money(quote?.shippingTotal ?? 0, quote?.currencyCode ?? "PHP")}
          </dd>
        </div>
        <div className="flex justify-between border-t border-outline-variant/20 pt-3 text-lg font-bold">
          <dt>Total</dt>
          <dd>
            {money(quote?.total ?? localTotal, quote?.currencyCode ?? "PHP")}
          </dd>
        </div>
      </dl>
      <label className="mt-6 flex gap-3 text-sm">
        <input
          checked={termsAccepted}
          data-testid="checkout-terms-checkbox"
          onChange={(event) => onTermsAcceptedChange(event.target.checked)}
          type="checkbox"
        />
        <span>
          I agree to the {" "}
          <Link className="underline" href="/terms">
            Terms
          </Link>{" "}
          and {" "}
          <Link className="underline" href="/privacy">
            Privacy Policy
          </Link>
          .
        </span>
      </label>
      <button
        className="mt-6 w-full rounded bg-primary px-5 py-3 text-sm font-bold text-on-primary disabled:cursor-not-allowed disabled:opacity-40"
        data-testid="checkout-submit-pay"
        disabled={
          loading ||
          !["cod", "card", "qrph"].includes(paymentMethod) ||
          !linesLength ||
          !quote ||
          !termsAccepted ||
          !addressReady
        }
        onClick={onSubmit}
        type="button"
      >
        {loading
          ? "Placing order…"
          : paymentMethod !== "cod"
            ? `Continue to secure payment${quote ? ` (${money(quote.total, quote.currencyCode)})` : ""}`
            : `Place order${quote ? ` (${money(quote.total, quote.currencyCode)})` : ""}`}
      </button>
      {error ? (
        <p className="mt-4 text-sm text-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
