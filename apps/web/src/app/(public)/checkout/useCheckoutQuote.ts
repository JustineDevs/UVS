"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  storefrontShippingAddressSchema,
  type StorefrontShippingAddress,
} from "@universal-music-store/validation";
import {
  previewCheckoutTotals,
  type CheckoutTotalsPreview,
} from "@/lib/checkout-worker";
import type { CartLine } from "@/lib/cart";
import {
  selectCheckoutPaymentMethod,
  type CheckoutPaymentMethod,
} from "./checkout-state";

type UseCheckoutQuoteOptions = {
  lines: CartLine[];
  deliveryAddress: StorefrontShippingAddress | null;
  setPaymentMethod: Dispatch<SetStateAction<CheckoutPaymentMethod>>;
};

type UseCheckoutQuoteResult = {
  quote: CheckoutTotalsPreview | null;
  quoteError: string | null;
};

/** Calculates the current delivery quote and cancels stale requests on edits. */
export function useCheckoutQuote({
  lines,
  deliveryAddress,
  setPaymentMethod,
}: UseCheckoutQuoteOptions): UseCheckoutQuoteResult {
  const [quote, setQuote] = useState<CheckoutTotalsPreview | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  useEffect(() => {
    if (
      !lines.length ||
      !deliveryAddress ||
      !storefrontShippingAddressSchema.safeParse(deliveryAddress).success
    ) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    const controller = new AbortController();
    void previewCheckoutTotals({
      lines: lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
      shippingMethodId: "nationwide",
      shippingAddress: {
        line1: deliveryAddress.line1,
        line2: deliveryAddress.line2,
        barangay: deliveryAddress.barangay,
        city: deliveryAddress.city,
        province: deliveryAddress.province,
        postalCode: deliveryAddress.postalCode,
        country: deliveryAddress.country,
        fullName: deliveryAddress.fullName,
        phone: deliveryAddress.phone,
      },
      signal: controller.signal,
    })
      .then((next) => {
        setQuote(next);
        setPaymentMethod((current) =>
          selectCheckoutPaymentMethod(current, next.paymentMethods),
        );
        setQuoteError(null);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setQuote(null);
          setQuoteError(
            reason instanceof Error
              ? reason.message
              : "Shipping quote unavailable.",
          );
        }
      });

    return () => controller.abort();
  }, [deliveryAddress, lines, setPaymentMethod]);

  return { quote, quoteError };
}
