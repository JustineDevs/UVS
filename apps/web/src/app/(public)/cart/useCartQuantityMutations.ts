"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  cartAvailabilityMessage,
  readCart,
  updateLineQuantity,
  type CartLine,
} from "@/lib/cart";

type QuantityErrors = Record<string, string>;
type PendingQuantity = { desired: number; running: boolean };

export function useCartQuantityMutations({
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
}: {
  cartId: string | null;
  lines: CartLine[];
  reconciling: boolean;
  authoritativeTotal: number | null;
  reconcile: () => Promise<void>;
  refresh: () => void;
  scheduleReconcile: () => void;
  invalidateAuthority: () => void;
  setCartId: (_cartId: string | null) => void;
  setLineErrors: Dispatch<SetStateAction<QuantityErrors>>;
}) {
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>(
    {},
  );
  const [quantityErrors, setQuantityErrors] = useState<QuantityErrors>({});
  const [quantityStatus, setQuantityStatus] = useState("");
  const pendingQuantityRef = useRef<Record<string, PendingQuantity>>({});
  const pendingQuantityValidationRef = useRef<Record<string, number>>({});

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
              invalidateAuthority();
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

  return {
    quantityDrafts,
    setQuantityDrafts,
    quantityErrors,
    setQuantityErrors,
    quantityStatus,
    commitQuantity,
  };
}
