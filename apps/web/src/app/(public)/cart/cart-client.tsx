"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  readCart,
  mergeReconciledCartLines,
  writeCart,
  updateLineQuantity,
  readCartRevision,
  cartAvailabilityMessage,
  parseCartQuantityInput,
  isCartCheckoutBlocked,
  subscribeToCartUpdates,
} from "@/lib/cart";
import { shouldUnoptimizeImage } from "@/lib/image-helpers";
import { useCart } from "@/context/CartContext";
import { StarterKitItems } from "@/components/ProductStarterKit";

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

export function CartPageClient() {
  const {
    cartId,
    lines,
    hydrationSource,
    isHydrating,
    replaceLines,
    setCartId,
  } = useCart();
  const [mounted, setMounted] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [authoritativeTotal, setAuthoritativeTotal] = useState<number | null>(
    null,
  );
  const [reconciledAt, setReconciledAt] = useState<string | null>(null);
  const [currencyCode, setCurrencyCode] = useState("PHP");
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>(
    {},
  );
  const [quantityErrors, setQuantityErrors] = useState<Record<string, string>>(
    {},
  );
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [quantityStatus, setQuantityStatus] = useState("");
  const reconcileAbortRef = useRef<AbortController | null>(null);
  const reconcileTimerRef = useRef<number | null>(null);
  const reconcileSequenceRef = useRef(0);
  const pendingQuantityRef = useRef<
    Record<string, { desired: number; running: boolean }>
  >({});
  const pendingQuantityValidationRef = useRef<Record<string, number>>({});

  const refresh = useCallback(() => {
    const next = readCart();
    replaceLines(next);
    const localCurrency = next.find((line) => line.currencyCode)?.currencyCode;
    if (localCurrency) setCurrencyCode(localCurrency);
  }, [replaceLines]);

  const reconcile = useCallback(async () => {
    reconcileAbortRef.current?.abort();
    const sequence = ++reconcileSequenceRef.current;
    const current = readCart();
    const startingRevision = readCartRevision();
    if (!current.length) {
      replaceLines([]);
      setAuthoritativeTotal(null);
      setReconciledAt(null);
      setReconcileError(null);
      return;
    }
    setReconciling(true);
    setReconcileError(null);
    const controller = new AbortController();
    reconcileAbortRef.current = controller;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(8_000),
    ]);
    try {
      const response = await fetch("/api/cart/reconcile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal,
        body: JSON.stringify({
          lines: current.map(({ variantId, quantity }) => ({
            variantId,
            quantity,
          })),
        }),
      });
      if (sequence !== reconcileSequenceRef.current) return;
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          lines?: Array<{ variantId?: string; status?: string }>;
        } | null;
        const nextLineErrors: Record<string, string> = {};
        for (const line of payload?.lines ?? []) {
          if (typeof line.variantId === "string" && line.status === "error") {
            nextLineErrors[line.variantId] =
              "This item could not be refreshed. Try again.";
          }
        }
        setLineErrors(nextLineErrors);
        setAuthoritativeTotal(null);
        setReconciledAt(null);
        setReconcileError(
          "Prices and availability could not be refreshed. Refresh before checkout.",
        );
        // Keep the local draft visible so the customer can explicitly retry.
        // Re-hydrating here can replace a valid local bag with an empty server
        // snapshot before the recovery action is available.
        return;
      }
      const payload = (await response.json()) as {
        lines?: Array<{
          variantId: string;
          quantity?: number;
          slug?: string;
          name?: string;
          sku?: string;
          type?: string;
          finish?: string;
          price?: number;
          thumbnail?: string;
          availableQuantity?: number | null;
          currencyCode?: string;
          status?: string;
        }>;
        cartTotal?: number;
        currency?: string;
        reconciledAt?: string;
      };
      if (sequence !== reconcileSequenceRef.current) return;
      if (readCartRevision() !== startingRevision) {
        refresh();
        return;
      }
      const next = mergeReconciledCartLines(current, payload.lines ?? []);
      setLineErrors({});
      // The current page applies the authoritative response immediately via
      // replaceLines. Avoid emitting the same-tab update event here: the cart
      // subscription treats that event as an external change and would start
      // reconciliation again indefinitely.
      writeCart(next, { sameTab: false });
      replaceLines(next);
      if (typeof payload.currency === "string" && payload.currency.trim()) {
        setCurrencyCode(payload.currency.trim().toUpperCase());
      }
      setAuthoritativeTotal(
        typeof payload.cartTotal === "number" &&
          Number.isFinite(payload.cartTotal)
          ? payload.cartTotal
          : null,
      );
      setReconciledAt(
        typeof payload.reconciledAt === "string" ? payload.reconciledAt : null,
      );
      setReconcileError(null);
    } catch {
      if (sequence !== reconcileSequenceRef.current) return;
      setAuthoritativeTotal(null);
      setReconciledAt(null);
      setLineErrors({});
      setReconcileError(
        "Prices and availability could not be refreshed. Refresh before checkout.",
      );
    } finally {
      if (sequence === reconcileSequenceRef.current) {
        reconcileAbortRef.current = null;
        setReconciling(false);
      }
    }
  }, [refresh, replaceLines]);

  const scheduleReconcile = useCallback(() => {
    if (reconcileTimerRef.current !== null) {
      window.clearTimeout(reconcileTimerRef.current);
    }
    reconcileTimerRef.current = window.setTimeout(() => {
      reconcileTimerRef.current = null;
      void reconcile();
    }, 150);
  }, [reconcile]);

  useEffect(() => {
    setMounted(true);
    if (isHydrating) return;
    void reconcile();
    const onCartUpdate = () => {
      reconcileAbortRef.current?.abort();
      reconcileSequenceRef.current += 1;
      // Adopt the persisted envelope before reconciling so another tab cannot
      // leave the controlled quantity input on the previous local snapshot.
      refresh();
      void reconcile();
    };
    const unsubscribe = subscribeToCartUpdates(onCartUpdate);
    return () => {
      reconcileAbortRef.current?.abort();
      if (reconcileTimerRef.current !== null) {
        window.clearTimeout(reconcileTimerRef.current);
      }
      unsubscribe();
    };
  }, [isHydrating, reconcile, refresh]);

  function commitQuantity(
    variantId: string,
    quantity: number,
    skipReconcileGuard = false,
  ): void {
    const line = lines.find((candidate) => candidate.variantId === variantId);
    const availableQuantity = line?.availableQuantity;
    if (!skipReconcileGuard && (reconciling || authoritativeTotal === null)) {
      pendingQuantityValidationRef.current[variantId] = quantity;
      setQuantityStatus("Refreshing availability before saving quantity.");
      void reconcile().then(() => {
        const requested = pendingQuantityValidationRef.current[variantId];
        delete pendingQuantityValidationRef.current[variantId];
        if (requested === undefined) return;
        const latest = readCart().find(
          (candidate) => candidate.variantId === variantId,
        );
        const latestAvailable = latest?.availableQuantity;
        if (
          requested > 0 &&
          latest &&
          latestAvailable !== null &&
          latestAvailable !== undefined &&
          requested > latestAvailable
        ) {
          setQuantityErrors((errors) => ({
            ...errors,
            [variantId]: cartAvailabilityMessage(latestAvailable),
          }));
          setQuantityDrafts((drafts) => ({
            ...drafts,
            [variantId]: String(latest.quantity),
          }));
          setQuantityStatus("Quantity was not changed.");
          return;
        }
        commitQuantity(variantId, requested, true);
      });
      return;
    }
    if (
      quantity > 0 &&
      availableQuantity !== null &&
      availableQuantity !== undefined &&
      quantity > availableQuantity
    ) {
      setQuantityErrors((errors) => ({
        ...errors,
        [variantId]: cartAvailabilityMessage(availableQuantity),
      }));
      setQuantityDrafts((drafts) => ({
        ...drafts,
        [variantId]: String(line?.quantity ?? availableQuantity),
      }));
      setQuantityStatus("Quantity was not changed.");
      return;
    }
    const pending = pendingQuantityRef.current[variantId] ?? {
      desired: quantity,
      running: false,
    };
    pending.desired = quantity;
    pendingQuantityRef.current[variantId] = pending;
    if (pending.running) return;
    pending.running = true;

    void (async () => {
      try {
        while (true) {
          const requested = pending.desired;
          let failed = false;
          try {
            if (cartId) {
              const response = await fetch("/api/cart/line", {
                method: requested === 0 ? "DELETE" : "PUT",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  variantId,
                  ...(requested > 0 ? { quantity: requested } : {}),
                }),
              });
              if (!response.ok) {
                const payload = (await response.json().catch(() => null)) as {
                  code?: string;
                } | null;
                if (payload?.code === "CART_COMPLETED") {
                  setCartId(null);
                } else {
                  failed = true;
                  setLineErrors((errors) => ({
                    ...errors,
                    [variantId]:
                      requested === 0
                        ? "This item could not be removed from the server cart. Try again."
                        : "This quantity could not be saved to the server cart. Try again.",
                  }));
                  setQuantityStatus(
                    requested === 0
                      ? "The item was not removed. Try again."
                      : "The quantity was not saved. Try again.",
                  );
                }
              }
            }
            if (!failed) {
              updateLineQuantity(variantId, requested);
              setQuantityStatus(
                requested === 0
                  ? "Item removed from your bag."
                  : "Quantity updated.",
              );
              setAuthoritativeTotal(null);
              setReconciledAt(null);
              setQuantityDrafts((drafts) => {
                const next = { ...drafts };
                delete next[variantId];
                return next;
              });
              setQuantityErrors((errors) => {
                const next = { ...errors };
                delete next[variantId];
                return next;
              });
              refresh();
              scheduleReconcile();
            }
          } catch {
            failed = true;
            setLineErrors((errors) => ({
              ...errors,
              [variantId]:
                "The quantity could not be saved. Check your connection and try again.",
            }));
            setQuantityStatus("The quantity was not saved. Try again.");
          }
          if (pending.desired === requested) break;
        }
      } finally {
        if (pendingQuantityRef.current[variantId] === pending) {
          delete pendingQuantityRef.current[variantId];
        }
      }
    })();
  }

  if (!mounted) {
    return (
      <div
        className="space-y-4 py-8"
        aria-busy="true"
        aria-label="Loading your bag"
        data-testid="cart-loading-skeleton"
      >
        <div className="h-5 w-1/3 animate-pulse rounded bg-surface-container-high" />
        <div className="h-11 w-full animate-pulse rounded bg-surface-container-high" />
        <div className="h-11 w-2/3 animate-pulse rounded bg-surface-container-high" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="space-y-6 py-8 text-center">
        <p className="sr-only" role="status" aria-live="polite">
          {quantityStatus}
        </p>
        <p className="text-on-surface-variant text-sm">Your bag is empty.</p>
        <Link
          href="/shop"
          className="inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-bold text-on-primary hover:opacity-90"
        >
          Browse the shop
        </Link>
      </div>
    );
  }

  const hasStockConflict = lines.some(
    (line) =>
      line.availableQuantity !== null &&
      line.availableQuantity !== undefined &&
      line.quantity > line.availableQuantity,
  );
  const checkoutBlocked = isCartCheckoutBlocked({
    reconciling,
    hasStockConflict,
    reconcileError,
    authoritativeTotal,
  });
  // Keep a stable, disabled recovery CTA visible while the live catalog
  // reconciliation is still in flight. This prevents the checkout action
  // from disappearing during the short hydration/reconciliation window.
  const checkoutUnavailable =
    checkoutBlocked || reconciling || Boolean(reconcileError);
  const includedItems = [
    ...new Set(lines.flatMap((line) => line.includedItems ?? [])),
  ];

  return (
    <div
      className="grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      data-cart-source={hydrationSource}
    >
      <div className="p-4 sm:p-6">
        <p className="sr-only" role="status" aria-live="polite">
          {quantityStatus}
        </p>
        <ul className="grid gap-3" aria-label="Items in your bag">
          {lines.map((l) => (
            <li
              key={l.variantId}
              className="group grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 rounded-3xl border border-outline-variant/15 bg-surface-container-lowest p-3 shadow-sm transition-shadow duration-200 hover:shadow-md sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-5 sm:p-4"
            >
              {l.thumbnail ? (
                <div className="relative aspect-square w-[4.5rem] flex-shrink-0 overflow-hidden rounded-2xl bg-surface-container-low sm:w-24">
                  <Image
                    src={l.thumbnail}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 96px, 72px"
                    className="object-cover transition-transform duration-300 ease-out group-hover:scale-105"
                    unoptimized={shouldUnoptimizeImage(l.thumbnail)}
                  />
                </div>
              ) : (
                <div className="flex aspect-square w-[4.5rem] flex-shrink-0 items-center justify-center rounded-2xl bg-surface-container-low text-on-surface-variant sm:w-24">
                  <ShoppingBag aria-hidden="true" className="size-5" />
                </div>
              )}
              <div className="min-w-0 sm:pt-1">
                <Link
                  href={`/shop/${l.slug}`}
                  className="block truncate text-sm font-bold text-primary transition-colors hover:text-primary/70 sm:text-base"
                >
                  {l.name}
                </Link>
                <p className="mt-1 text-xs text-on-surface-variant">
                  {[l.type, l.finish].filter(Boolean).join(" / ") || "Default"}
                  {l.sku ? (
                    <span className="text-on-surface-variant/70">
                      {" "}
                      · {l.sku}
                    </span>
                  ) : null}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="flex size-10 items-center justify-center rounded-xl bg-surface-container-high text-sm transition-transform hover:opacity-90 active:scale-95"
                    onClick={() => {
                      void commitQuantity(l.variantId, l.quantity - 1);
                    }}
                    aria-label="Decrease quantity"
                  >
                    <Minus aria-hidden="true" className="size-4" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={l.availableQuantity ?? undefined}
                    inputMode="numeric"
                    value={quantityDrafts[l.variantId] ?? String(l.quantity)}
                    onFocus={() =>
                      setQuantityDrafts((drafts) => ({
                        ...drafts,
                        [l.variantId]: String(l.quantity),
                      }))
                    }
                    onChange={(event) => {
                      setQuantityDrafts((drafts) => ({
                        ...drafts,
                        [l.variantId]: event.target.value,
                      }));
                      setQuantityErrors((errors) => {
                        const next = { ...errors };
                        delete next[l.variantId];
                        return next;
                      });
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      const next = parseCartQuantityInput(
                        event.currentTarget.value,
                      );
                      if (next === null) {
                        setQuantityErrors((errors) => ({
                          ...errors,
                          [l.variantId]:
                            "Enter a whole number, or 0 to remove.",
                        }));
                        return;
                      }
                      void commitQuantity(l.variantId, next);
                    }}
                    onBlur={(event) => {
                      const next = parseCartQuantityInput(
                        event.currentTarget.value,
                      );
                      if (next === null) {
                        setQuantityErrors((errors) => ({
                          ...errors,
                          [l.variantId]:
                            "Enter a whole number, or 0 to remove.",
                        }));
                        return;
                      }
                      void commitQuantity(l.variantId, next);
                    }}
                    className="h-10 w-14 rounded-xl border border-outline-variant/30 bg-surface px-2 text-center text-sm font-bold tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    aria-label={`Quantity for ${l.name}`}
                    aria-invalid={Boolean(quantityErrors[l.variantId])}
                    aria-describedby={
                      quantityErrors[l.variantId]
                        ? `quantity-error-${l.variantId}`
                        : l.availableQuantity !== null &&
                            l.availableQuantity !== undefined
                          ? `quantity-stock-${l.variantId}`
                          : undefined
                    }
                  />
                  <button
                    type="button"
                    className="flex size-10 items-center justify-center rounded-xl bg-surface-container-high text-sm transition-transform hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={() => {
                      void commitQuantity(l.variantId, l.quantity + 1);
                    }}
                    disabled={
                      l.availableQuantity !== null &&
                      l.availableQuantity !== undefined &&
                      l.quantity >= l.availableQuantity
                    }
                    aria-label="Increase quantity"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    className="ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-destructive/5 hover:text-destructive"
                    onClick={() => {
                      void commitQuantity(l.variantId, 0);
                    }}
                    aria-label={`Remove ${l.name} from bag`}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    <span className="sr-only">Remove</span>
                  </button>
                </div>
                {quantityErrors[l.variantId] ? (
                  <p
                    id={`quantity-error-${l.variantId}`}
                    className="mt-2 text-xs font-medium text-error"
                    role="alert"
                  >
                    {quantityErrors[l.variantId]}
                  </p>
                ) : null}
                {l.availableQuantity !== null &&
                l.availableQuantity !== undefined &&
                l.quantity > l.availableQuantity ? (
                  <p
                    id={`quantity-stock-${l.variantId}`}
                    className="mt-2 text-xs font-medium text-error"
                    role="alert"
                  >
                    {cartAvailabilityMessage(l.availableQuantity)}
                  </p>
                ) : null}
                {lineErrors[l.variantId] ? (
                  <p
                    className="mt-2 text-xs font-medium text-error"
                    role="alert"
                  >
                    {lineErrors[l.variantId]}
                  </p>
                ) : null}
              </div>
              <p
                className={`col-start-2 row-start-1 justify-self-end text-sm font-bold tabular-nums sm:col-start-3 ${
                  authoritativeTotal === null
                    ? "text-on-surface-variant"
                    : "text-primary"
                }`}
                data-price-source={
                  authoritativeTotal === null
                    ? "local-cache"
                    : "catalog-reconciled"
                }
                aria-label={
                  authoritativeTotal === null
                    ? `Estimated price for ${l.name}; refresh before checkout`
                    : `Current price for ${l.name}`
                }
              >
                {formatCartMoney(
                  l.price * l.quantity,
                  l.currencyCode ?? currencyCode,
                )}
              </p>
            </li>
          ))}
        </ul>
        {includedItems.length ? (
          <section
            className="mt-4 rounded-3xl border border-outline-variant/15 bg-surface-container-low p-4"
            aria-labelledby="cart-starter-kit"
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2
                id="cart-starter-kit"
                className="text-sm font-bold text-primary"
              >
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
      <aside className="h-fit space-y-6 border-t border-outline-variant/20 bg-surface-container-low/45 p-5 lg:sticky lg:top-28 lg:border-l lg:border-t-0 lg:p-6">
        <div className="flex items-center justify-between border-b border-outline-variant/20 pb-5">
          <div>
            <span className="text-sm font-semibold text-on-surface-variant">
              Cart total
            </span>
            <p
              className="mt-1 text-xs text-on-surface-variant"
              data-testid="cart-total-source"
            >
              {authoritativeTotal === null
                ? "Estimate from your saved bag; refresh before checkout."
                : "Updated from the live catalog; shipping and taxes are calculated at checkout."}
            </p>
            {authoritativeTotal !== null && reconciledAt ? (
              <p
                className="mt-1 text-xs text-on-surface-variant"
                data-testid="cart-last-reconciled"
              >
                Last checked{" "}
                {new Date(reconciledAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            ) : null}
          </div>
          <span
            className={`text-lg font-bold tabular-nums ${
              authoritativeTotal === null
                ? "text-on-surface-variant"
                : "text-primary"
            }`}
            data-testid="authoritative-cart-total"
            data-total-source={
              authoritativeTotal === null ? "local-cache" : "catalog-reconciled"
            }
            aria-label={
              authoritativeTotal === null
                ? "Estimated cart total; refresh before checkout"
                : "Updated cart total from the live catalog"
            }
          >
            {formatCartMoney(
              authoritativeTotal ??
                lines.reduce(
                  (total, line) => total + line.price * line.quantity,
                  0,
                ),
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
          <p
            id="cart-checkout-blocked"
            className="sr-only"
            role="status"
            aria-live="polite"
          >
            {reconciling
              ? "Refreshing prices and availability before checkout."
              : reconcileError
                ? "Refresh prices and availability before checkout."
                : "Remove unavailable items or reduce quantities before checkout."}
          </p>
        ) : null}
      </aside>
    </div>
  );
}
