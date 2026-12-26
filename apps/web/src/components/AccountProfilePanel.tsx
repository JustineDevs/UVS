"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  isPhilippinesMobilePhone,
  storefrontCustomerProfilePatchSchema,
  type StorefrontShippingAddress,
} from "@universal-music-store/validation";
import {
  AccountAddressesEditor,
  AccountProfileDetails,
  AccountProfileHeader,
} from "./AccountProfilePanelViews";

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
      <AccountProfileHeader mode={mode} message={msg} />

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
        <AccountProfileDetails
          email={initial.email}
          displayName={displayName}
          onDisplayNameChange={setDisplayName}
          phone={phone}
          onPhoneChange={setPhone}
          avatarUrl={avatarUrl}
          feedbackId={feedbackId}
        />
      ) : (
        <AccountAddressesEditor
          addresses={addresses}
          openAddresses={openAddresses}
          setOpenAddresses={setOpenAddresses}
          addAddress={addAddress}
          updateAddress={updateAddress}
          setDefaultAddress={setDefaultAddress}
          removeAddress={removeAddress}
          feedbackId={feedbackId}
        />
      )}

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
