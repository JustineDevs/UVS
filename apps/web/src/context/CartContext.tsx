"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { CartLine } from "@/lib/cart";
import {
  readCart,
  readCartRevision,
  selectHydratedCart,
  subscribeToCartUpdates,
  writeCart,
} from "@/lib/cart";
import { readResponseJson } from "@/lib/read-response-json";

type CartContextValue = {
  cartId: string | null;
  lines: CartLine[];
  hydrationSource:
    | "server"
    | "local-draft"
    | "local-fallback"
    | "empty-server"
    | "unavailable";
  isHydrating: boolean;
  refresh: () => Promise<void>;
  setCartId: (_cartId: string | null) => void;
  replaceLines: (_lines: CartLine[]) => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [cartId, setCartId] = useState<string | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [hydrationSource, setHydrationSource] =
    useState<CartContextValue["hydrationSource"]>("unavailable");
  const [isHydrating, setIsHydrating] = useState(true);
  const refreshControllerRef = useRef<AbortController | null>(null);
  const refreshGenerationRef = useRef(0);

  const refresh = useCallback(async () => {
    refreshControllerRef.current?.abort();
    const controller = new AbortController();
    refreshControllerRef.current = controller;
    const generation = ++refreshGenerationRef.current;
    const isCurrent = () =>
      refreshGenerationRef.current === generation && !controller.signal.aborted;
    setIsHydrating(true);
    const hydrationRevision = readCartRevision();
    try {
      const res = await fetch("/api/cart/resume", { signal: controller.signal });
      const data = await readResponseJson(res, {} as {
        lines?: CartLine[];
        cartId?: string | null;
        error?: string;
        skipped?: boolean;
        available?: boolean;
      });
      if (!isCurrent()) return;
      // Read after the request resolves so an add made during hydration wins
      // over a stale server snapshot returned by the navigation request.
      const localDraft = readCart();
      const localChanged = readCartRevision() !== hydrationRevision;
      if (Array.isArray(data.lines) && data.lines.length > 0) {
        const nextLines = selectHydratedCart(
          localDraft,
          data.lines,
          localChanged,
        );
        if (nextLines !== localDraft) writeCart(nextLines);
        setLines(nextLines);
        setCartId(typeof data.cartId === "string" ? data.cartId : null);
        setHydrationSource(nextLines === localDraft ? "local-draft" : "server");
      } else if (
        !data.cartId ||
        data.available === false ||
        data.error === "unavailable" ||
        data.skipped
      ) {
        setLines(localDraft);
        setCartId(null);
        setHydrationSource(
          localDraft.length > 0 ? "local-fallback" : "unavailable",
        );
      } else if (localDraft.length > 0) {
        // A server cart can be empty or stale while a just-added local draft is navigating.
        setLines(localDraft);
        setCartId(data.cartId);
        setHydrationSource("local-draft");
      } else {
        // A known server cart with no lines is authoritative; do not resurrect stale local lines.
        writeCart([]);
        setLines([]);
        setCartId(data.cartId);
        setHydrationSource("empty-server");
      }
    } catch {
      if (!isCurrent()) return;
      setLines(readCart());
      setCartId(null);
      setHydrationSource("local-fallback");
    } finally {
      if (isCurrent()) {
        setIsHydrating(false);
        refreshControllerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const syncLocalLines = () => setLines(readCart());
    const unsubscribe = subscribeToCartUpdates(syncLocalLines);
    return () => {
      unsubscribe();
      refreshControllerRef.current?.abort();
    };
  }, [refresh]);

  const value = useMemo(
    () => ({
      cartId,
      lines,
      hydrationSource,
      isHydrating,
      refresh,
      setCartId,
      replaceLines: setLines,
    }),
    [cartId, lines, hydrationSource, isHydrating, refresh],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
