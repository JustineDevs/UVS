"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  trackSearchSuggestionClick,
  trackSearchSuggestionRequest,
} from "@/lib/analytics";
import {
  CatalogSearchTypeaheadView,
  type CatalogSearchSuggestion,
} from "@/components/CatalogSearchTypeaheadView";

export function CatalogSearchTypeahead({
  initialQ,
  category,
  type,
  finish,
  brand,
  pickupConfig,
  bodyWood,
  condition,
  minPrice,
  maxPrice,
  sort,
  variant = "catalog",
}: {
  initialQ?: string;
  category?: string;
  type?: string;
  finish?: string;
  brand?: string;
  pickupConfig?: string;
  bodyWood?: string;
  condition?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: string;
  variant?: "catalog" | "header";
}) {
  const router = useRouter();
  const instanceId = useId().replace(/:/g, "");
  const inputId = `catalog-typeahead-${instanceId}`;
  const resultsId = `catalog-typeahead-results-${instanceId}`;
  const [q, setQ] = useState(initialQ ?? "");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CatalogSearchSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [suggestionError, setSuggestionError] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const wrapRef = useRef<HTMLFormElement>(null);
  const isHeader = variant === "header";

  const runSuggest = useCallback(async (term: string) => {
    const t = term.trim();
    if (t.length < 2) {
      requestRef.current?.abort();
      setItems([]);
      setSuggestionError(false);
      return;
    }
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setItems([]);
    setActiveIndex(-1);
    setLoading(true);
    setSuggestionError(false);
    try {
      const res = await fetch(
        `/api/shop/search-suggest?q=${encodeURIComponent(t)}`,
        { signal: controller.signal },
      );
      if (!res.ok) throw new Error("suggestions unavailable");
      const data = (await res.json()) as { suggestions?: CatalogSearchSuggestion[] };
      if (controller.signal.aborted) return;
      const nextItems = Array.isArray(data.suggestions) ? data.suggestions : [];
      trackSearchSuggestionRequest({
        queryLength: t.length,
        resultCount: nextItems.length,
      });
      setItems(nextItems);
      setActiveIndex(-1);
    } catch {
      if (controller.signal.aborted) {
        return;
      }
      setItems([]);
      setSuggestionError(true);
    } finally {
      if (requestRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void runSuggest(q);
    }, 220);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      requestRef.current?.abort();
    };
  }, [q, runSuggest]);

  useEffect(() => {
    function close(ev: MouseEvent) {
      if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false);
    }
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  function buildShopUrl(search: string) {
    const p = new URLSearchParams();
    if (category) p.set("category", category);
    if (type) p.set("type", type);
    if (finish) p.set("finish", finish);
    if (brand) p.set("brand", brand);
    if (pickupConfig) p.set("pickupConfig", pickupConfig);
    if (bodyWood) p.set("bodyWood", bodyWood);
    if (condition) p.set("condition", condition);
    if (minPrice != null) p.set("minPrice", String(minPrice));
    if (maxPrice != null) p.set("maxPrice", String(maxPrice));
    if (sort && sort !== "newest") p.set("sort", sort);
    if (search.trim()) p.set("q", search.trim());
    const s = p.toString();
    return s ? `/shop?${s}` : "/shop";
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(buildShopUrl(q));
    setOpen(false);
  }

  return (
    <CatalogSearchTypeaheadView
      wrapRef={wrapRef}
      inputId={inputId}
      resultsId={resultsId}
      isHeader={isHeader}
      query={q}
      open={open}
      items={items}
      activeIndex={activeIndex}
      loading={loading}
      suggestionError={suggestionError}
      onSubmit={submitSearch}
      onQueryChange={(value) => {
        setItems([]);
        setActiveIndex(-1);
        setSuggestionError(false);
        setQ(value);
        setOpen(true);
      }}
      onFocus={() => setOpen(true)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          setOpen(false);
          setActiveIndex(-1);
          return;
        }
        if (event.key === "ArrowDown" && items.length) {
          event.preventDefault();
          setOpen(true);
          setActiveIndex((i) => (i + 1) % items.length);
          return;
        }
        if (event.key === "ArrowUp" && items.length) {
          event.preventDefault();
          setOpen(true);
          setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
          return;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          if (activeIndex >= 0 && items[activeIndex]) {
            router.push(`/shop/${items[activeIndex].slug}`);
          } else {
            router.push(buildShopUrl(q));
          }
          setOpen(false);
        }
      }}
      onSuggestionClick={(index) => {
        trackSearchSuggestionClick({ position: index, resultCount: items.length });
        setOpen(false);
      }}
      onSuggestionHover={setActiveIndex}
      onViewAll={() => {
        router.push(buildShopUrl(q));
        setOpen(false);
      }}
    />
  );
}
