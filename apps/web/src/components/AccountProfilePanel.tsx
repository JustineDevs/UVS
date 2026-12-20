"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Check, LockKeyhole } from "lucide-react";
import {
  isPhilippinesMobilePhone,
  storefrontCustomerProfilePatchSchema,
  type StorefrontShippingAddress,
} from "@universal-music-store/validation";
import { PhilippineAddressFields } from "./PhilippineAddressFields";
import { PhilippinePhoneInput } from "./PhilippinePhoneInput";

type Initial = {
  email: string;
  displayName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  shippingAddresses: StorefrontShippingAddress[];
  updatedAt: string | null;
};

function emptyAddress(): StorefrontShippingAddress {
  return {
    id: crypto.randomUUID(),
    isDefault: false,
    fullName: "",
    phone: "",
    line1: "",
    barangay: "",
    city: "",
    province: "",
    postalCode: "",
    country: "PH",
  };
}

export function AccountProfilePanel({
  initial,
  mode = "profile",
}: {
  initial: Initial;
  mode?: "profile" | "addresses";
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initial.displayName ?? "");
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [avatarUrl] = useState(initial.avatarUrl ?? "");
  const [addresses, setAddresses] = useState<StorefrontShippingAddress[]>(() =>
    initial.shippingAddresses.length > 0
      ? initial.shippingAddresses.map((address) => ({
          ...address,
          id: address.id ?? crypto.randomUUID(),
        }))
      : [],
  );
  const [openAddresses, setOpenAddresses] = useState<Record<string, boolean>>({});
  const updatedAtRef = useRef(initial.updatedAt);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reauthUrl, setReauthUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  const feedbackId = err ? "account-profile-error" : undefined;

  useEffect(() => {
    if (err) feedbackRef.current?.focus();
  }, [err]);

  function addAddress() {
    if (addresses.length >= 5) return;
    setAddresses((a) => [...a, emptyAddress()]);
  }

  function updateAddress(
    i: number,
    patch: Partial<StorefrontShippingAddress>,
  ) {
    setAddresses((prev) =>
      prev.map((row, j) =>
        j === i
          ? { ...row, ...patch }
          : patch.isDefault === true
            ? { ...row, isDefault: false }
            : row,
      ),
    );
  }

  function setDefaultAddress(index: number) {
    setAddresses((prev) => prev.map((address, i) => ({ ...address, isDefault: i === index })));
    setMsg(null);
  }

  function removeAddress(i: number) {
    setAddresses((prev) => {
      const wasDefault = prev[i]?.isDefault === true || (prev.every((address) => address.isDefault !== true) && i === 0);
      const next = prev.filter((_, j) => j !== i);
      if (!wasDefault || next.length === 0) return next;
      return next.map((address, index) => ({ ...address, isDefault: index === 0 }));
    });
    setMsg(null);
  }

  async function save() {
    setErr(null);
    setReauthUrl(null);
    setMsg(null);
    const ph = phone.trim();
    if (ph && !isPhilippinesMobilePhone(ph)) {
      setErr("Use a Philippine mobile (+63 or 09XXXXXXXXX).");
      return;
    }
    const defaultAddressIndex = Math.max(
      0,
      addresses.findIndex((address) => address.isDefault === true),
    );
    const normalizedAddresses = addresses.map((address, index) => ({
      ...address,
      isDefault: index === defaultAddressIndex,
    }));
    const parsed = storefrontCustomerProfilePatchSchema.safeParse({
      updatedAt: updatedAtRef.current ?? undefined,
      displayName: displayName.trim() || undefined,
      phone: ph || undefined,
      avatarUrl: avatarUrl.trim() || undefined,
      shippingAddresses: normalizedAddresses,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const addressIndex = issue?.path[0] === "shippingAddresses" && typeof issue.path[1] === "number"
        ? issue.path[1] + 1
        : null;
      setErr(`${addressIndex ? `Address ${addressIndex}: ` : ""}${issue?.message ?? "Check your profile fields and try again."}`);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updatedAt: parsed.data.updatedAt,
          displayName: parsed.data.displayName,
          phone: parsed.data.phone,
          avatarUrl: parsed.data.avatarUrl,
          shippingAddresses: parsed.data.shippingAddresses,
        }),
      });
      const j = (await res.json()) as { error?: string; updatedAt?: string; reauthUrl?: string };
      if (!res.ok) {
        if (j.reauthUrl) {
          setErr(j.error ?? "Recent sign-in required.");
          setReauthUrl(j.reauthUrl);
          return;
        }
        setErr(j.error ?? "Save failed.");
        return;
      }
      if (j.updatedAt) updatedAtRef.current = j.updatedAt;
      setMsg("Saved.");
      router.refresh();
    } catch {
      setErr("Network error.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6 sm:p-8 md:col-span-2">
      {mode === "profile" ? (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-headline text-2xl font-bold tracking-tight text-primary">
              Profile information
            </h2>
            <p className="mt-2 text-sm leading-6 text-on-surface-variant">
              Keep your contact details current for order updates and delivery.
            </p>
          </div>
          {msg ? (
            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"
              role="status"
              aria-live="polite"
            >
              <Check className="size-3.5" aria-hidden="true" />
              {msg}
            </span>
          ) : null}
        </div>
      ) : (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-headline text-2xl font-bold tracking-tight text-primary">
              Shipping addresses
            </h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              Save up to five delivery locations and choose a default for checkout.
            </p>
          </div>
          {msg ? (
            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"
              role="status"
              aria-live="polite"
            >
              <Check className="size-3.5" aria-hidden="true" />
              {msg}
            </span>
          ) : null}
        </div>
      )}

      {err ? (
        <p
          ref={feedbackRef}
          id="account-profile-error"
          className="mt-4 text-sm text-red-700"
          role="alert"
          tabIndex={-1}
        >
          {err}
          {reauthUrl ? (
            <>
              {" "}
              <a
                href={reauthUrl}
                className="font-semibold underline underline-offset-2"
              >
                Sign in again
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {mode === "profile" ? (
        <div className="mt-8 space-y-8">
          <div className="flex items-center gap-4 border-b border-outline-variant/15 pb-6">
            <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-container-low text-primary ring-1 ring-outline-variant/20">
              {avatarUrl ? <Image src={avatarUrl} alt="" width={80} height={80} className="size-full object-cover" unoptimized /> : <span className="text-2xl font-semibold">{(displayName || initial.email || "U").slice(0, 1).toUpperCase()}</span>}
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-primary">{displayName || "Your account"}</p>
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
                  value={initial.email}
                  readOnly
                  aria-readonly="true"
                />
                <LockKeyhole className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant" aria-label="Managed by Google" />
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
                onChange={(e) => setDisplayName(e.target.value)}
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
                onChange={setPhone}
                aria-describedby={feedbackId}
                placeholder="+639XXXXXXXXX or 09XXXXXXXXX"
                autoComplete="tel"
              />
            </div>
          </div>
        </div>
      ) : null}

      {mode === "addresses" ? <div className="mt-8">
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
        {addresses.map((a, i) => {
          const addressKey = a.id ?? [a.fullName, a.phone, a.line1, a.city, a.province, a.postalCode].join("|");
          const firstAddressKey = addresses[0]?.id ?? [addresses[0]?.fullName, addresses[0]?.phone, addresses[0]?.line1, addresses[0]?.city, addresses[0]?.province, addresses[0]?.postalCode].join("|");
          const isDefault = a.isDefault || (addresses.every((address) => address.isDefault !== true) && addressKey === firstAddressKey);
          return (
              <li
                key={addressKey}
                className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest shadow-sm"
              >
                <details
                  open={openAddresses[addressKey] ?? addressKey === firstAddressKey}
                  onToggle={(event) => {
                    const nextOpen = event.currentTarget.open;
                    setOpenAddresses((current) => ({
                      ...current,
                      [addressKey]: nextOpen,
                    }));
                  }}
                >
                  <summary className="flex flex-wrap cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="rounded-full border border-outline-variant/25 bg-surface-container-low px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                        {a.label?.trim() || `Address ${i + 1}`}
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
                            onClick={() => setDefaultAddress(i)}
                            className="min-h-11 rounded-full border border-primary/30 px-3 text-xs font-semibold text-primary transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          >
                            Make default
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm("Remove this saved address?")) removeAddress(i);
                          }}
                          className="min-h-11 px-1 text-xs font-semibold text-on-surface-variant underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          aria-label={`Remove ${a.label?.trim() || `Address ${i + 1}`}`}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor={`account-address-${i}-full-name`} className="text-sm font-medium text-primary">
                      Full name
                    </label>
                    <input
                      id={`account-address-${i}-full-name`}
                      className="mt-1 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
                      value={a.fullName}
                      onChange={(e) =>
                        updateAddress(i, { fullName: e.target.value })
                      }
                      aria-describedby={feedbackId}
                      maxLength={120}
                    />
                  </div>
                  <div>
                    <label htmlFor={`account-address-${i}-phone`} className="text-sm font-medium text-primary">
                      Phone
                    </label>
                    <PhilippinePhoneInput
                      id={`account-address-${i}-phone`}
                      value={a.phone}
                      onChange={(phone) => updateAddress(i, { phone })}
                      aria-describedby={feedbackId}
                      autoComplete="shipping tel"
                    />
                  </div>
                  <div>
                    <label htmlFor={`account-address-${i}-label`} className="text-sm font-medium text-primary">
                      Label (optional)
                    </label>
                    <input
                      id={`account-address-${i}-label`}
                      className="mt-1 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
                      value={a.label ?? ""}
                      onChange={(e) =>
                        updateAddress(i, { label: e.target.value })
                      }
                      aria-describedby={feedbackId}
                      maxLength={60}
                      placeholder="Home, Office…"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <PhilippineAddressFields
                      address={a}
                      idPrefix={`account-address-${i}`}
                      onChange={(next) => updateAddress(i, next)}
                    />
                  </div>
                  <div>
                    <label htmlFor={`account-address-${i}-country`} className="text-sm font-medium text-primary">
                      Country
                    </label>
                    <select
                      id={`account-address-${i}-country`}
                      className="mt-1 w-full rounded border border-outline-variant/30 px-3 py-2 text-sm"
                      value={a.country}
                      onChange={() => updateAddress(i, { country: "PH" })}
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
      </div> : null}

      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="mt-8 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {saving ? "Saving…" : mode === "addresses" ? "Save addresses" : "Save changes"}
      </button>
    </section>
  );
}
