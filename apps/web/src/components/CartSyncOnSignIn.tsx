"use client";

import { useSession } from "@/lib/auth-client";
import { useEffect, useRef } from "react";

import { useCart } from "@/context/CartContext";
import {
  getCartMergeKey,
  parseCartMergeResponse,
  readCart,
  writeCart,
} from "@/lib/cart";

/**
 * Merges guest session lines into the Worker customer cart, then links the cookie cart.
 */
export function CartSyncOnSignIn() {
  const { data: session, status } = useSession();
  const { refresh } = useCart();
  const ran = useRef(false);

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.email || ran.current) {
      return;
    }
    ran.current = true;
    const controller = new AbortController();
    let active = true;
    void (async () => {
      try {
        const guestLines = readCart();
        if (guestLines.length > 0) {
          const res = await fetch("/api/cart/merge", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              mergeKey: getCartMergeKey(),
              guestLines: guestLines.map((l) => ({
                variantId: l.variantId,
                quantity: l.quantity,
              })),
            }),
          });
          if (!active || controller.signal.aborted) return;
          if (res.status === 401) {
            // Keep the API unauthenticated response strict, but do not retry a
            // stale client session forever from the shared storefront layout.
            return;
          }
          const data = (await res.json()) as { lines?: unknown };
          const mergedLines = parseCartMergeResponse(res.ok, data.lines);
          if (!mergedLines) {
            throw new Error("Cart merge did not return a complete result");
          }
          // An empty successful result is authoritative: keep the tombstone
          // so stale guest lines cannot reappear during the next hydration.
          writeCart(mergedLines);
          await refresh();
        } else {
          const res = await fetch("/api/cart/attach-customer", {
            method: "POST",
            signal: controller.signal,
          });
          if (!active || controller.signal.aborted) return;
          if (res.status === 401) return;
          if (res.status === 429) {
            // A mounted session should not retry into the same rate-limit
            // window. A later sign-in/navigation remount can try again.
            return;
          }
          if (!res.ok) throw new Error("Cart attachment failed");
        }
      } catch {
        if (!active || controller.signal.aborted) return;
        ran.current = false;
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [status, session?.user?.email, refresh]);

  return null;
}
