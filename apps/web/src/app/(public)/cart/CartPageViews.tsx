"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { cartAvailabilityMessage, parseCartQuantityInput, type CartLine } from "@/lib/cart";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";
import { StarterKitItems } from "@/components/ProductStarterKit";

type QuantityErrors = Record<string, string>;

function formatCartMoney(amount: number, currencyCode: string): string {
  try {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: currencyCode,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toLocaleString("en-PH")}`;
  }
}

function CartLineMedia({ thumbnail }: { thumbnail?: string | null }) {
  return thumbnail ? (
    <div className="relative aspect-square w-[4.5rem] flex-shrink-0 overflow-hidden rounded-2xl bg-surface-container-low sm:w-24">
      <Image
        src={thumbnail}
        alt=""
        fill
        sizes="(min-width: 640px) 96px, 72px"
        className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
        unoptimized={shouldUnoptimizeImage(thumbnail)}
      />
    </div>
  ) : (
    <div className="flex aspect-square w-[4.5rem] flex-shrink-0 items-center justify-center rounded-2xl bg-surface-container-low text-on-surface-variant sm:w-24">
      <ShoppingBag aria-hidden="true" className="size-5" />
    </div>
  );
}

function CartLineQuantityControls({
  line,
  quantityDrafts,
  setQuantityDrafts,
  quantityErrors,
  setQuantityErrors,
  commitQuantity,
}: {
  line: CartLine;
  quantityDrafts: Record<string, string>;
  setQuantityDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  quantityErrors: QuantityErrors;
  setQuantityErrors: Dispatch<SetStateAction<QuantityErrors>>;
  commitQuantity: (_variantId: string, _quantity: number) => void;
}) {
  const commitDraft = (value: string) => {
    const next = parseCartQuantityInput(value);
    if (next === null) {
      setQuantityErrors((errors) => ({
        ...errors,
        [line.variantId]: "Enter a whole number, or 0 to remove.",
      }));
      return;
    }
    commitQuantity(line.variantId, next);
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="flex size-10 items-center justify-center rounded-xl bg-surface-container-high text-sm transition-transform hover:opacity-90 active:scale-95"
        onClick={() => commitQuantity(line.variantId, line.quantity - 1)}
        aria-label="Decrease quantity"
      >
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <input
        type="number"
        min={0}
        max={line.availableQuantity ?? undefined}
        inputMode="numeric"
        value={quantityDrafts[line.variantId] ?? String(line.quantity)}
        onFocus={() =>
          setQuantityDrafts((drafts) => ({
            ...drafts,
            [line.variantId]: String(line.quantity),
          }))
        }
        onChange={(event) => {
          setQuantityDrafts((drafts) => ({
            ...drafts,
            [line.variantId]: event.target.value,
          }));
          setQuantityErrors((errors) => {
            const next = { ...errors };
            delete next[line.variantId];
            return next;
          });
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          commitDraft(event.currentTarget.value);
        }}
        onBlur={(event) => commitDraft(event.currentTarget.value)}
        className="h-10 w-14 rounded-xl border border-outline-variant/30 bg-surface px-2 text-center text-sm font-bold tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        aria-label={`Quantity for ${line.name}`}
        aria-invalid={Boolean(quantityErrors[line.variantId])}
        aria-describedby={
          quantityErrors[line.variantId]
            ? `quantity-error-${line.variantId}`
            : line.availableQuantity !== null && line.availableQuantity !== undefined
              ? `quantity-stock-${line.variantId}`
              : undefined
        }
      />
      <button
        type="button"
        className="flex size-10 items-center justify-center rounded-xl bg-surface-container-high text-sm transition-transform hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        onClick={() => commitQuantity(line.variantId, line.quantity + 1)}
        disabled={
          line.availableQuantity !== null &&
          line.availableQuantity !== undefined &&
          line.quantity >= line.availableQuantity
        }
        aria-label="Increase quantity"
      >
        <Plus aria-hidden="true" className="size-4" />
      </button>
      <button
        type="button"
        className="ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-destructive/5 hover:text-destructive"
        onClick={() => commitQuantity(line.variantId, 0)}
        aria-label={`Remove ${line.name} from bag`}
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
        <span className="sr-only">Remove</span>
      </button>
    </div>
  );
}

function CartLineFeedback({
  line,
  quantityError,
  lineError,
}: {
  line: CartLine;
  quantityError?: string;
  lineError?: string;
}) {
  return (
    <>
      {quantityError ? (
        <p id={`quantity-error-${line.variantId}`} className="mt-2 text-xs font-medium text-error" role="alert">
          {quantityError}
        </p>
      ) : null}
      {line.availableQuantity !== null &&
      line.availableQuantity !== undefined &&
      line.quantity > line.availableQuantity ? (
        <p id={`quantity-stock-${line.variantId}`} className="mt-2 text-xs font-medium text-error" role="alert">
          {cartAvailabilityMessage(line.availableQuantity)}
        </p>
      ) : null}
      {lineError ? (
        <p className="mt-2 text-xs font-medium text-error" role="alert">
          {lineError}
        </p>
      ) : null}
    </>
  );
}

export function CartLineList({
  lines,
  quantityDrafts,
  setQuantityDrafts,
  quantityErrors,
  setQuantityErrors,
  lineErrors,
  authoritativeTotal,
  currencyCode,
  commitQuantity,
  includedItems,
}: {
  lines: CartLine[];
  quantityDrafts: Record<string, string>;
  setQuantityDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  quantityErrors: QuantityErrors;
  setQuantityErrors: Dispatch<SetStateAction<QuantityErrors>>;
  lineErrors: Record<string, string>;
  authoritativeTotal: number | null;
  currencyCode: string;
  commitQuantity: (_variantId: string, _quantity: number) => void;
  includedItems: string[];
}) {
  return (
    <div className="p-4 sm:p-6">
      <ul className="grid gap-3" aria-label="Items in your bag">
        {lines.map((line) => (
          <CartLineItem
            key={line.variantId}
            line={line}
            quantityDrafts={quantityDrafts}
            setQuantityDrafts={setQuantityDrafts}
            quantityErrors={quantityErrors}
            setQuantityErrors={setQuantityErrors}
            lineErrors={lineErrors}
            authoritativeTotal={authoritativeTotal}
            currencyCode={currencyCode}
            commitQuantity={commitQuantity}
          />
        ))}
      </ul>
      {includedItems.length ? (
        <section
          className="mt-4 rounded-3xl border border-outline-variant/15 bg-surface-container-low p-4"
          aria-labelledby="cart-starter-kit"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="cart-starter-kit" className="text-sm font-bold text-primary">
              Your starter kit is included
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant">
              With this order
            </span>
          </div>
          <div className="mt-3">
            <StarterKitItems items={includedItems} />
          </div>
        </section>
      ) : null}
    </div>
  );
}

function CartLineItem({
  line,
  quantityDrafts,
  setQuantityDrafts,
  quantityErrors,
  setQuantityErrors,
  lineErrors,
  authoritativeTotal,
  currencyCode,
  commitQuantity,
}: {
  line: CartLine;
  quantityDrafts: Record<string, string>;
  setQuantityDrafts: Dispatch<SetStateAction<Record<string, string>>>;
  quantityErrors: QuantityErrors;
  setQuantityErrors: Dispatch<SetStateAction<QuantityErrors>>;
  lineErrors: Record<string, string>;
  authoritativeTotal: number | null;
  currencyCode: string;
  commitQuantity: (_variantId: string, _quantity: number) => void;
}) {
  return (
    <li className="group grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 rounded-3xl border border-outline-variant/15 bg-surface-container-lowest p-3 shadow-sm transition-shadow duration-200 hover:shadow-md sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-5 sm:p-4">
      <CartLineMedia thumbnail={line.thumbnail} />
      <div className="min-w-0 sm:pt-1">
        <Link
          href={`/shop/${line.slug}`}
          className="block truncate text-sm font-bold text-primary transition-colors hover:text-primary/70 sm:text-base"
        >
          {line.name}
        </Link>
        <p className="mt-1 text-xs text-on-surface-variant">
          {[line.type, line.finish].filter(Boolean).join(" / ") || "Default"}
          {line.sku ? <span className="text-on-surface-variant/70"> · {line.sku}</span> : null}
        </p>
        <CartLineQuantityControls
          line={line}
          quantityDrafts={quantityDrafts}
          setQuantityDrafts={setQuantityDrafts}
          quantityErrors={quantityErrors}
          setQuantityErrors={setQuantityErrors}
          commitQuantity={commitQuantity}
        />
        <CartLineFeedback
          line={line}
          quantityError={quantityErrors[line.variantId]}
          lineError={lineErrors[line.variantId]}
        />
      </div>
      <p
        className={`col-start-2 row-start-1 justify-self-end text-sm font-bold tabular-nums sm:col-start-3 ${
          authoritativeTotal === null ? "text-on-surface-variant" : "text-primary"
        }`}
        data-price-source={authoritativeTotal === null ? "local-cache" : "catalog-reconciled"}
        aria-label={
          authoritativeTotal === null
            ? `Estimated price for ${line.name}; refresh before checkout`
            : `Current price for ${line.name}`
        }
      >
        {formatCartMoney(line.price * line.quantity, line.currencyCode ?? currencyCode)}
      </p>
    </li>
  );
}

export function CartSummary({
  lines,
  authoritativeTotal,
  currencyCode,
  reconciledAt,
  reconcileError,
  reconciling,
  checkoutUnavailable,
  reconcile,
}: {
  lines: CartLine[];
  authoritativeTotal: number | null;
  currencyCode: string;
  reconciledAt: string | null;
  reconcileError: string | null;
  reconciling: boolean;
  checkoutUnavailable: boolean;
  reconcile: () => Promise<void>;
}) {
  return (
    <aside className="h-fit space-y-6 border-t border-outline-variant/20 bg-surface-container-low/45 p-5 lg:sticky lg:top-28 lg:border-l lg:border-t-0 lg:p-6">
      <div className="flex items-center justify-between border-b border-outline-variant/20 pb-5">
        <div>
          <span className="text-sm font-semibold text-on-surface-variant">Cart total</span>
          <p className="mt-1 text-xs text-on-surface-variant" data-testid="cart-total-source">
            {authoritativeTotal === null
              ? "Estimate from your saved bag; refresh before checkout."
              : "Updated from the live catalog; shipping and taxes are calculated at checkout."}
          </p>
          {authoritativeTotal !== null && reconciledAt ? (
            <p className="mt-1 text-xs text-on-surface-variant" data-testid="cart-last-reconciled">
              Last checked {new Date(reconciledAt).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Manila" })}
            </p>
          ) : null}
        </div>
        <span
          className={`text-lg font-bold tabular-nums ${authoritativeTotal === null ? "text-on-surface-variant" : "text-primary"}`}
          data-testid="authoritative-cart-total"
          data-total-source={authoritativeTotal === null ? "local-cache" : "catalog-reconciled"}
          aria-label={
            authoritativeTotal === null
              ? "Estimated cart total; refresh before checkout"
              : "Updated cart total from the live catalog"
          }
        >
          {formatCartMoney(
            authoritativeTotal ?? lines.reduce((total, line) => total + line.price * line.quantity, 0),
            currencyCode,
          )}
        </span>
      </div>
      {reconcileError ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm text-error">{reconcileError}</p>
          <button
            type="button"
            onClick={() => void reconcile()}
            className="min-h-11 rounded border border-error/40 px-3 py-2 text-xs font-semibold text-error hover:bg-error/5"
          >
            Refresh bag
          </button>
        </div>
      ) : null}
      <div className="flex flex-col gap-3">
        {checkoutUnavailable ? (
          <button
            type="button"
            disabled
            aria-describedby="cart-checkout-blocked"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-6 py-3 text-sm font-bold text-on-primary opacity-60"
          >
            {reconciling
              ? "Refreshing prices…"
              : reconcileError
                ? "Refresh before checkout"
                : "Resolve unavailable items"}
          </button>
        ) : (
          <Link
            href="/checkout"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-6 py-3 text-sm font-bold text-on-primary hover:opacity-90"
          >
            Proceed to checkout
          </Link>
        )}
      </div>
      {checkoutUnavailable ? (
        <p id="cart-checkout-blocked" className="sr-only" role="status" aria-live="polite">
          {reconciling
            ? "Refreshing prices and availability before checkout."
            : reconcileError
              ? "Refresh prices and availability before checkout."
              : "Remove unavailable items or reduce quantities before checkout."}
        </p>
      ) : null}
    </aside>
  );
}
