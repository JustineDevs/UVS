"use client";

import Link from "next/link";
import { PhilippinePhoneInput } from "@/components/PhilippinePhoneInput";
import type { StorefrontShippingAddress } from "@universal-music-store/validation";

type Props = {
  address: StorefrontShippingAddress | null;
  customerName: string;
  validationMessage: string | null;
  showIncompleteMessage: boolean;
  onNameChange: (_name: string) => void;
  onPhoneChange: (_phone: string) => void;
};

export function CheckoutDeliveryAddress({
  address,
  customerName,
  validationMessage,
  showIncompleteMessage,
  onNameChange,
  onPhoneChange,
}: Props) {
  return (
    <div className="mt-8 border-t border-outline-variant/20 pt-6">
      <h3 className="font-headline text-lg font-bold text-primary">Delivery address</h3>
      <p className="mt-1 text-sm text-on-surface-variant">
        Your default delivery address comes from your customer profile. Review the details before placing your order.
      </p>
      {address ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-primary">
            Recipient name
            <input
              aria-describedby={validationMessage ? "checkout-address-error" : undefined}
              aria-invalid={Boolean(validationMessage)}
              className="mt-1 w-full rounded border border-outline-variant/30 bg-surface-container-lowest px-3 py-2 text-sm"
              value={customerName}
              onChange={(event) => onNameChange(event.target.value)}
              autoComplete="shipping name"
            />
            {validationMessage ? (
              <p id="checkout-address-error" className="mt-1 text-xs text-error" role="alert">
                {validationMessage}
              </p>
            ) : null}
          </label>
          <label className="block text-sm font-medium text-primary">
            <span className="block">Mobile number</span>
            <PhilippinePhoneInput
              id="checkout-mobile-number"
              value={address.phone}
              onChange={onPhoneChange}
            />
          </label>
          <div className="sm:col-span-2 rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4">
            <div className="flex items-start justify-between gap-4">
              <p className="text-sm font-semibold text-primary">Default delivery address</p>
              <Link
                className="shrink-0 text-xs font-semibold text-primary underline underline-offset-2 transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                href="/account/addresses"
              >
                Manage address
              </Link>
            </div>
            <p className="mt-2 text-sm text-primary">
              {address.line1}{address.line2 ? `, ${address.line2}` : ""}
            </p>
            <p className="mt-1 text-sm text-on-surface-variant">
              {[address.barangay, address.city, address.province, address.postalCode].filter(Boolean).join(", ")}
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-error">Add a delivery address before checkout.</p>
      )}
      {showIncompleteMessage ? (
        <p className="mt-4 text-xs text-on-surface-variant">
          Complete or update your delivery address in{" "}
          <Link className="font-semibold underline" href="/account/addresses">
            saved addresses
          </Link>{" "}
          before placing the order.
        </p>
      ) : null}
    </div>
  );
}
