"use client";

import type { Dispatch, SetStateAction } from "react";
import Image from "next/image";
import { Check, LockKeyhole } from "lucide-react";
import type { StorefrontShippingAddress } from "@universal-music-store/validation";
import { PhilippineAddressFields } from "./PhilippineAddressFields";
import { PhilippinePhoneInput } from "./PhilippinePhoneInput";

type ProfileMode = "profile" | "addresses";

type ProfileHeaderProps = {
  mode: ProfileMode;
  message: string | null;
};

export function AccountProfileHeader({ mode, message }: ProfileHeaderProps) {
  const title = mode === "profile" ? "Profile information" : "Shipping addresses";
  const description =
    mode === "profile"
      ? "Keep your contact details current for order updates and delivery."
      : "Save up to five delivery locations and choose a default for checkout.";

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="font-headline text-2xl font-bold tracking-tight text-primary">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-on-surface-variant">
          {description}
        </p>
      </div>
      {message ? (
        <span
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"
          role="status"
          aria-live="polite"
        >
          <Check className="size-3.5" aria-hidden="true" />
          {message}
        </span>
      ) : null}
    </div>
  );
}

type ProfileDetailsProps = {
  email: string;
  displayName: string;
  onDisplayNameChange: (_value: string) => void;
  phone: string;
  onPhoneChange: (_value: string) => void;
  avatarUrl: string;
  feedbackId?: string;
};

export function AccountProfileDetails({
  email,
  displayName,
  onDisplayNameChange,
  phone,
  onPhoneChange,
  avatarUrl,
  feedbackId,
}: ProfileDetailsProps) {
  return (
    <div className="mt-8 space-y-8">
      <div className="flex items-center gap-4 border-b border-outline-variant/15 pb-6">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-container-low text-primary ring-1 ring-outline-variant/20">
          {avatarUrl ? (
            <Image src={avatarUrl} alt="" width={80} height={80} className="size-full object-cover" unoptimized />
          ) : (
            <span className="text-2xl font-semibold">
              {(displayName || email || "U").slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-primary">
            {displayName || "Your account"}
          </p>
          <p className="mt-1 text-sm text-on-surface-variant">Signed in with Google</p>
        </div>
      </div>

      <div className="space-y-6">
        <div>
          <label htmlFor="account-email" className="block text-sm font-semibold text-primary">
            Email address
          </label>
          <div className="relative mt-2">
            <input
              id="account-email"
              className="w-full rounded-lg border border-outline-variant/30 bg-surface-container-low px-3 py-2.5 pr-10 text-sm text-on-surface-variant"
              value={email}
              readOnly
              aria-readonly="true"
            />
            <LockKeyhole
              className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant"
              aria-label="Managed by Google"
            />
          </div>
        </div>
        <div>
          <label htmlFor="account-display-name" className="block text-sm font-semibold text-primary">
            Display name <span className="font-normal text-on-surface-variant">(optional)</span>
          </label>
          <input
            id="account-display-name"
            className="mt-2 w-full rounded-lg border border-outline-variant/30 px-3 py-2.5 text-sm"
            value={displayName}
            onChange={(event) => onDisplayNameChange(event.target.value)}
            aria-describedby={feedbackId}
            maxLength={120}
            placeholder="How we greet you in emails"
          />
        </div>
        <div>
          <label htmlFor="account-phone" className="block text-sm font-semibold text-primary">
            Mobile number <span className="font-normal text-on-surface-variant">(Philippines)</span>
          </label>
          <PhilippinePhoneInput
            id="account-phone"
            value={phone}
            onChange={onPhoneChange}
            aria-describedby={feedbackId}
            placeholder="+639XXXXXXXXX or 09XXXXXXXXX"
            autoComplete="tel"
          />
        </div>
      </div>
    </div>
  );
}

type AddressEditorProps = {
  addresses: StorefrontShippingAddress[];
  openAddresses: Record<string, boolean>;
  setOpenAddresses: Dispatch<SetStateAction<Record<string, boolean>>>;
  addAddress: () => void;
  updateAddress: (_index: number, _patch: Partial<StorefrontShippingAddress>) => void;
  setDefaultAddress: (_index: number) => void;
  removeAddress: (_index: number) => void;
  feedbackId?: string;
};

function addressKey(address: StorefrontShippingAddress) {
  return address.id ?? [address.fullName, address.phone, address.line1, address.city, address.province, address.postalCode].join("|");
}

export function AccountAddressesEditor({
  addresses,
  openAddresses,
  setOpenAddresses,
  addAddress,
  updateAddress,
  setDefaultAddress,
  removeAddress,
  feedbackId,
}: AddressEditorProps) {
  const firstAddressKey = addresses[0] ? addressKey(addresses[0]) : "";

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-headline text-xs font-bold uppercase tracking-widest text-primary">
          Saved addresses <span className="font-normal tracking-normal text-on-surface-variant">({addresses.length} of 5)</span>
        </h3>
        <button
          type="button"
          onClick={addAddress}
          disabled={addresses.length >= 5}
          className="rounded-lg border border-outline-variant/30 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide disabled:opacity-40"
        >
          Add address
        </button>
      </div>
      <p className="mt-2 text-xs text-on-surface-variant">
        Expand an address to edit, set it as your checkout default, or remove it. Changes apply when you save.
      </p>

      {addresses.length === 0 ? (
        <p className="mt-4 text-sm text-on-surface-variant">
          No saved addresses yet. Add one for faster checkout notes.
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {addresses.map((address, index) => {
            const key = addressKey(address);
            const isDefault =
              address.isDefault ||
              (addresses.every((row) => row.isDefault !== true) && key === firstAddressKey);
            return (
              <li
                key={key}
                className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest shadow-sm"
              >
                <details
                  open={openAddresses[key] ?? key === firstAddressKey}
                  onToggle={(event) => {
                    const nextOpen = event.currentTarget.open;
                    setOpenAddresses((current) => ({ ...current, [key]: nextOpen }));
                  }}
                >
                  <summary className="flex flex-wrap cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="rounded-full border border-outline-variant/25 bg-surface-container-low px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                        {address.label?.trim() || `Address ${index + 1}`}
                      </span>
                      {isDefault ? (
                        <span className="rounded-full bg-primary px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-on-primary">
                          Default for checkout
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs font-semibold text-on-surface-variant">Edit address</span>
                  </summary>
                  <div className="border-t border-outline-variant/15 px-5 pb-5 pt-5">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-container-low px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-primary">
                          {isDefault ? "Default delivery address" : "Choose as your checkout default"}
                        </p>
                        <p className="mt-0.5 text-xs text-on-surface-variant">
                          {isDefault ? "Used automatically at checkout." : "This address is available for future checkouts."}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-3">
                        {!isDefault ? (
                          <button
                            type="button"
                            onClick={() => setDefaultAddress(index)}
                            className="min-h-11 rounded-full border border-primary/30 px-3 text-xs font-semibold text-primary transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            Make default
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm("Remove this saved address?")) removeAddress(index);
                          }}
                          className="min-h-11 px-1 text-xs font-semibold text-on-surface-variant underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          aria-label={`Remove ${address.label?.trim() || `Address ${index + 1}`}`}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 [&>*]:min-w-0">
                      <div className="sm:col-span-2">
                        <label htmlFor={`account-address-${index}-full-name`} className="text-sm font-medium text-primary">
                          Full name
                        </label>
                        <input
                          id={`account-address-${index}-full-name`}
                          className="mt-1 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
                          value={address.fullName}
                          onChange={(event) => updateAddress(index, { fullName: event.target.value })}
                          aria-describedby={feedbackId}
                          maxLength={120}
                        />
                      </div>
                      <div>
                        <label htmlFor={`account-address-${index}-phone`} className="text-sm font-medium text-primary">
                          Phone
                        </label>
                        <PhilippinePhoneInput
                          id={`account-address-${index}-phone`}
                          value={address.phone}
                          onChange={(phone) => updateAddress(index, { phone })}
                          aria-describedby={feedbackId}
                          autoComplete="shipping tel"
                        />
                      </div>
                      <div>
                        <label htmlFor={`account-address-${index}-label`} className="text-sm font-medium text-primary">
                          Label (optional)
                        </label>
                        <input
                          id={`account-address-${index}-label`}
                          className="mt-1 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
                          value={address.label ?? ""}
                          onChange={(event) => updateAddress(index, { label: event.target.value })}
                          aria-describedby={feedbackId}
                          maxLength={60}
                          placeholder="Home, Office…"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <PhilippineAddressFields
                          address={address}
                          idPrefix={`account-address-${index}`}
                          onChange={(next) => updateAddress(index, next)}
                        />
                      </div>
                      <div>
                        <label htmlFor={`account-address-${index}-country`} className="text-sm font-medium text-primary">
                          Country
                        </label>
                        <select
                          id={`account-address-${index}-country`}
                          className="mt-1 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
                          value={address.country}
                          onChange={() => updateAddress(index, { country: "PH" })}
                          aria-describedby={feedbackId}
                        >
                          <option value="PH">PH</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
