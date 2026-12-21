"use client";

import Link from "next/link";
import { isCartCheckoutBlocked } from "@/lib/cart";
import { useCart } from "@/context/CartContext";
import { useCartReconciliation } from "./useCartReconciliation";
import { useCartQuantityMutations } from "./useCartQuantityMutations";
import { CartLineList, CartSummary } from "./CartPageViews";

export function CartPageClient() {
  const {
    cartId,
    lines,
    hydrationSource,
    isHydrating,
    replaceLines,
    setCartId,
  } = useCart();
  const {
    mounted,
    reconciling,
    reconcileError,
    authoritativeTotal,
    reconciledAt,
    currencyCode,
    lineErrors,
    setLineErrors,
    reconcile,
    refresh,
    scheduleReconcile,
    invalidateAuthority,
  } = useCartReconciliation({ isHydrating, replaceLines });
  const {
    quantityDrafts,
    setQuantityDrafts,
    quantityErrors,
    setQuantityErrors,
    quantityStatus,
    commitQuantity,
  } = useCartQuantityMutations({
    cartId,
    lines,
    reconciling,
    authoritativeTotal,
    reconcile,
    refresh,
    scheduleReconcile,
    invalidateAuthority,
    setCartId,
    setLineErrors,
  });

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
    <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start" data-cart-source={hydrationSource}>
      <CartLineList
        lines={lines}
        quantityDrafts={quantityDrafts}
        setQuantityDrafts={setQuantityDrafts}
        quantityErrors={quantityErrors}
        setQuantityErrors={setQuantityErrors}
        lineErrors={lineErrors}
        authoritativeTotal={authoritativeTotal}
        currencyCode={currencyCode}
        commitQuantity={commitQuantity}
        includedItems={includedItems}
      />
      <CartSummary
        lines={lines}
        authoritativeTotal={authoritativeTotal}
        currencyCode={currencyCode}
        reconciledAt={reconciledAt}
        reconcileError={reconcileError}
        reconciling={reconciling}
        checkoutUnavailable={checkoutUnavailable}
        reconcile={reconcile}
      />
    </div>
  );
}
