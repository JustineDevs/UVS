"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useSession } from "@/lib/auth-client";
import {
  clearCart,
  updateLineQuantity,
} from "@/lib/cart";
import {
  startCheckout,
} from "@/lib/checkout-worker";
import {
  StorefrontCard,
  StorefrontPageFrame,
  StorefrontPageHeader,
} from "@/components/storefront/StorefrontPagePrimitives";
import { CheckoutTrustBadges } from "@/components/CheckoutTrustBadges";
import {
  storefrontShippingAddressSchema,
} from "@universal-music-store/validation";
import type { CheckoutPaymentMethod } from "@/components/PaymentMethodCards";
import { CheckoutDeliveryAddress } from "./CheckoutDeliveryAddress";
import { CheckoutLineItems } from "./CheckoutLineItems";
import { CheckoutOrderSummary } from "./CheckoutOrderSummary";
import { checkoutAddressValidationMessage } from "./checkout-state";
import { useCheckoutProfile } from "./useCheckoutProfile";
import { useCheckoutQuote } from "./useCheckoutQuote";
import { useCheckoutCartLines } from "./useCheckoutCartLines";

export function CheckoutClient(): React.ReactElement {
  const router = useRouter();
  const { data: session, status: authStatus } = useSession();
  const { lines } = useCheckoutCartLines();
  const [note, setNote] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [paymentMethod, setPaymentMethod] =
    useState<CheckoutPaymentMethod>("cod");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    profileState,
    deliveryAddress,
    customerName,
    updateName,
    updatePhone,
  } = useCheckoutProfile({
    authStatus,
    userId: session?.user?.id,
  });
  const { quote, quoteError } = useCheckoutQuote({
    lines,
    deliveryAddress,
    setPaymentMethod,
  });

  const localTotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
    [lines],
  );
  const includedItems = useMemo(
    () => [...new Set(lines.flatMap((line) => line.includedItems ?? []))],
    [lines],
  );
  const addressReady = Boolean(
    deliveryAddress && storefrontShippingAddressSchema.safeParse(deliveryAddress).success,
  );
  const addressValidationMessage = useMemo(
    () => (addressReady ? null : checkoutAddressValidationMessage(deliveryAddress)),
    [addressReady, deliveryAddress],
  );

  async function submit(): Promise<void> {
    if (
      !["cod", "card", "qrph"].includes(paymentMethod) ||
      !termsAccepted ||
      !lines.length ||
      !quote ||
      !deliveryAddress ||
      !addressReady
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const includedKitNote = includedItems.length
        ? `Included starter kit: ${includedItems.join(", ")}`
        : "";
      const created = await startCheckout({
        lines: lines.map(({ variantId, quantity }) => ({
          variantId,
          quantity,
        })),
        note: [note.trim(), includedKitNote].filter(Boolean).join("\n"),
        checkoutAttemptKey: `checkout-${crypto.randomUUID()}`,
        fullName: deliveryAddress.fullName,
        phone: deliveryAddress.phone,
        shippingAddress: deliveryAddress,
        shippingMethodId: quote.appliedShippingOptionId ?? "nationwide",
        quoteFingerprint: quote.quoteFingerprint,
        paymentMethod,
      });
      clearCart();
      if (paymentMethod !== "cod" && created.checkoutUrl) {
        window.location.assign(created.checkoutUrl);
        return;
      }
      router.push(`/account/orders/${encodeURIComponent(created.orderId)}`);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not place the COD order.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (authStatus === "loading" || profileState === "loading")
    return (
      <StorefrontPageFrame>
        <p className="text-sm text-on-surface-variant">Preparing checkout…</p>
      </StorefrontPageFrame>
    );
  if (!session?.user)
    return (
      <StorefrontPageFrame>
        <StorefrontPageHeader
          title="Checkout"
          description="Sign in to use your saved delivery details and place your COD order."
        />
        <Link
          className="mt-6 inline-flex rounded bg-primary px-5 py-3 text-sm font-semibold text-on-primary"
          href="/login?callbackUrl=%2Fcheckout"
          data-testid="checkout-sign-in"
        >
          Sign in to continue
        </Link>
      </StorefrontPageFrame>
    );
  return (
    <StorefrontPageFrame width="wide">
      <StorefrontPageHeader
        title="Checkout"
        description="Review your bag and place your order."
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <StorefrontCard>
          <h2 className="font-headline text-xl font-bold text-primary">
            Order and delivery details
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Review what you’re ordering, then tell us where to deliver it.
          </p>
          <CheckoutLineItems
            lines={lines}
            includedItems={includedItems}
            onQuantityChange={updateLineQuantity}
          />
          {quoteError ? (
            <p
              className="mt-4 rounded bg-error/10 p-3 text-sm text-error"
              role="alert"
            >
              {quoteError}
            </p>
          ) : null}
          {profileState === "error" ? (
            <p
              className="mt-4 rounded bg-amber-50 p-3 text-sm text-amber-900"
              role="status"
            >
              Your saved details aren’t available right now. You can still enter
              your delivery address below.
            </p>
          ) : null}
          <CheckoutDeliveryAddress
            address={deliveryAddress}
            customerName={customerName}
            validationMessage={addressValidationMessage}
            showIncompleteMessage={profileState === "incomplete"}
            onNameChange={updateName}
            onPhoneChange={updatePhone}
          />
          <label
            className="mt-6 block text-sm font-semibold text-primary"
            htmlFor="delivery-note"
          >
            Delivery note{" "}
            <span className="font-normal text-on-surface-variant">
              (optional)
            </span>
          </label>
          <textarea
            id="delivery-note"
            className="mt-2 min-h-24 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <CheckoutTrustBadges embedded />
        </StorefrontCard>
        <StorefrontCard>
          <CheckoutOrderSummary
            quote={quote}
            localTotal={localTotal}
            deliveryAddress={deliveryAddress}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
            termsAccepted={termsAccepted}
            onTermsAcceptedChange={setTermsAccepted}
            loading={loading}
            addressReady={addressReady}
            linesLength={lines.length}
            error={error}
            onSubmit={() => void submit()}
          />
        </StorefrontCard>
      </div>
    </StorefrontPageFrame>
  );
}
