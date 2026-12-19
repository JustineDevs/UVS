"use client";

import { Banknote, CheckCircle2, CircleOff } from "lucide-react";
import Image from "next/image";

export type CheckoutPaymentMethod = "cod" | "card" | "qrph";

type Props = {
  value: CheckoutPaymentMethod;
  onChange: (_value: CheckoutPaymentMethod) => void;
  enabled?: Record<CheckoutPaymentMethod, boolean>;
};

const logoSources = {
  // The supplied Brandfetch GCash URL currently returns an HTML document rather than an image.
  // Keep the verified local SVG fallback so checkout never shows a broken provider mark.
  gcash: "/images/payments/gcash.png",
  maya: "/images/payments/maya-wordmark.svg",
  qrph: "/images/payments/qr-ph.png",
  visa: "/images/payments/visa.svg",
  mastercard: "/images/payments/mastercard.svg",
} as const;

function BrandMark({ brand }: { brand: "gcash" | "maya" | "cards" }): React.ReactElement {
  if (brand === "gcash") {
    return <Image alt="GCash" className="h-7 w-auto" height={24} src={logoSources.gcash} width={101} />;
  }
  if (brand === "maya") {
    return <Image alt="Maya" className="h-8 w-auto" height={32} src={logoSources.maya} width={96} />;
  }
  return <span aria-label="Visa and Mastercard" className="flex h-9 items-center gap-1.5"><Image alt="Visa" className="h-5 w-8 object-contain" height={24} src={logoSources.visa} width={32} /><Image alt="Mastercard" className="size-7" height={28} src={logoSources.mastercard} width={28} /></span>;
}

function WalletBrandMarks(): React.ReactElement {
  return (
    <span aria-label="GCash, Maya, and QR Ph" className="flex h-9 items-center gap-1">
      <span className="flex h-7 w-[4.5rem] items-center justify-center">
        <Image alt="GCash" className="max-h-6 w-auto max-w-full object-contain" height={24} src={logoSources.gcash} width={101} />
      </span>
      <span className="flex h-7 w-[4.5rem] items-center justify-center">
        <Image alt="Maya" className="max-h-6 w-auto max-w-[4rem] object-contain" height={32} src={logoSources.maya} width={96} />
      </span>
      <span className="flex h-7 w-[4.5rem] items-center justify-center">
        <Image alt="QR Ph" className="max-h-6 w-auto max-w-full object-contain" height={24} src={logoSources.qrph} width={101} />
      </span>
    </span>
  );
}

function RadioIndicator({ checked }: { checked: boolean }): React.ReactElement {
  return <span aria-hidden="true" className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? "border-primary" : "border-on-surface-variant/60"}`}>{checked ? <span className="size-2.5 rounded-full bg-primary" /> : null}</span>;
}

const methods = [
  { id: "cod" as const, label: "Cash on delivery", description: "Prepare payment when your order arrives.", brand: "cod" as const, available: true },
  { id: "qrph" as const, label: "QR Ph / InstaPay", description: "Scan with GCash, Maya, or a supported banking app.", brand: "qrph" as const, available: true },
  { id: "card" as const, label: "Credit or debit card", description: "Pay securely with Visa or Mastercard.", brand: "cards" as const, available: true },
];

export function PaymentMethodCards({ value, onChange, enabled }: Props): React.ReactElement {
  return (
    <fieldset className="mt-6" data-testid="checkout-payment-methods">
      <legend className="text-sm font-semibold text-primary">Payment method</legend>
      <p className="mt-1 text-xs leading-5 text-on-surface-variant">Choose how you’d like to pay.</p>
      <div className="mt-4 space-y-3">
        {methods.map(({ id, label, description, brand }, index) => {
          const available = enabled?.[id] ?? true;
          const selected = available && value === id;
          const inputId = `payment-method-${brand}-${index}`;
          return (
            <label className={`block rounded-xl border p-4 text-left transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${selected ? "border-primary bg-surface-container-lowest shadow-[0_8px_20px_rgba(15,23,42,0.07)]" : available ? "cursor-pointer border-outline-variant/40 bg-surface-container-lowest hover:-translate-y-px hover:border-primary/60 hover:shadow-[0_6px_16px_rgba(15,23,42,0.05)]" : "cursor-not-allowed border-outline-variant/25 bg-surface-container-lowest opacity-55"}`} htmlFor={inputId} key={inputId}>
              <span className="flex items-start gap-3">
                <input checked={selected} className="sr-only" disabled={!available} id={inputId} name="payment-method" onChange={() => onChange(id)} type="radio" value={id} />
                <RadioIndicator checked={selected} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <span className="text-sm font-bold text-primary">{label}</span>
                    <span className="shrink-0">{brand === "cod" ? <span className="inline-flex items-center gap-2"><Banknote className="size-5 text-primary" aria-hidden="true" />{selected ? <span className="rounded-full bg-yellow-300 px-2 py-1 text-[10px] font-bold text-yellow-950">Primary</span> : null}</span> : brand === "qrph" ? <WalletBrandMarks /> : <BrandMark brand={brand} />}</span>
                  </span>
                  <span className="mt-3 block text-xs leading-5 text-on-surface-variant">{description}</span>
                </span>
                <span className="mt-1 flex size-5 shrink-0 items-center justify-center" title={available ? "Enabled" : "Disabled"} aria-label={available ? "Enabled" : "Disabled"}>
                  {available ? <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" /> : <CircleOff className="size-4 text-on-surface-variant/50" aria-hidden="true" />}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
