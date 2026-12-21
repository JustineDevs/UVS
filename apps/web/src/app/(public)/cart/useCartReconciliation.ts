"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  mergeReconciledCartLines,
  readCart,
  readCartRevision,
  subscribeToCartUpdates,
  writeCart,
  type CartLine,
} from "@/lib/cart";
import {
  cartReconcileLineErrors,
  cartReconcileRequestLines,
  parseCartReconcileResponse,
} from "@/lib/cart-reconcile-state";

export function useCartReconciliation({
  isHydrating,
  replaceLines,
}: {
  isHydrating: boolean;
  replaceLines: (_lines: CartLine[]) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [authoritativeTotal, setAuthoritativeTotal] = useState<number | null>(
    null,
  );
  const [reconciledAt, setReconciledAt] = useState<string | null>(null);
  const [currencyCode, setCurrencyCode] = useState("PHP");
  const reconcileAbortRef = useRef<AbortController | null>(null);
  const reconcileTimerRef = useRef<number | null>(null);
  const reconcileSequenceRef = useRef(0);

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
          lines: cartReconcileRequestLines(current),
        }),
      });
      if (sequence !== reconcileSequenceRef.current) return;
      if (!response.ok) {
        setLineErrors(cartReconcileLineErrors(await response.json().catch(() => null)));
        setAuthoritativeTotal(null);
        setReconciledAt(null);
        setReconcileError(
          "Prices and availability could not be refreshed. Refresh before checkout.",
        );
        return;
      }
      const payload = parseCartReconcileResponse(await response.json());
      if (sequence !== reconcileSequenceRef.current) return;
      if (readCartRevision() !== startingRevision) {
        refresh();
        return;
      }
      const next = mergeReconciledCartLines(current, payload.lines);
      setLineErrors({});
      writeCart(next, { sameTab: false });
      replaceLines(next);
      if (payload.currencyCode) setCurrencyCode(payload.currencyCode);
      setAuthoritativeTotal(payload.cartTotal);
      setReconciledAt(payload.reconciledAt);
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

  const invalidateAuthority = useCallback(() => {
    setAuthoritativeTotal(null);
    setReconciledAt(null);
  }, []);

  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setMounted(true);
    if (isHydrating) return;
    void reconcile();
    const onCartUpdate = () => {
      reconcileAbortRef.current?.abort();
      reconcileSequenceRef.current += 1;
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

  return {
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
  };
}
