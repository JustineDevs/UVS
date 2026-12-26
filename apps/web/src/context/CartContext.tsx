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

export type CartResumeData = {
  lines?: CartLine[];
  cartId?: string | null;
  error?: string;
  skipped?: boolean;
  available?: boolean;
};

type CartHydrationSource = CartContextValue["hydrationSource"];

type CartHydrationResult = {
  lines: CartLine[];
  cartId: string | null;
  source: CartHydrationSource;
  persistLines: boolean;
};

/** Resolve a cart resume response without allowing a stale server snapshot to win. */
export function resolveCartHydration(
  data: CartResumeData,
  localDraft: CartLine[],
  localChanged: boolean,
): CartHydrationResult {
  if (Array.isArray(data.lines) && data.lines.length > 0) {
    const nextLines = selectHydratedCart(localDraft, data.lines, localChanged);
    return {
      lines: nextLines,
      cartId: typeof data.cartId === "string" ? data.cartId : null,
      source: nextLines === localDraft ? "local-draft" : "server",
      persistLines: nextLines !== localDraft,
    };
  }

  if (
    !data.cartId ||
    data.available === false ||
    data.error === "unavailable" ||
    data.skipped
  ) {
    return {
      lines: localDraft,
      cartId: null,
      source: localDraft.length > 0 ? "local-fallback" : "unavailable",
      persistLines: false,
    };
  }

  if (localDraft.length > 0) {
    return {
      lines: localDraft,
      cartId: data.cartId,
      source: "local-draft",
      persistLines: false,
    };
  }

  return {
    lines: [],
    cartId: data.cartId,
    source: "empty-server",
    persistLines: true,
  };
}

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
      const data = await readResponseJson(res, {} as CartResumeData);
      if (!isCurrent()) return;
      // Read after the request resolves so an add made during hydration wins
      // over a stale server snapshot returned by the navigation request.
      const localDraft = readCart();
      const localChanged = readCartRevision() !== hydrationRevision;
      const hydration = resolveCartHydration(data, localDraft, localChanged);
      if (hydration.persistLines) writeCart(hydration.lines);
      setLines(hydration.lines);
      setCartId(hydration.cartId);
      setHydrationSource(hydration.source);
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
