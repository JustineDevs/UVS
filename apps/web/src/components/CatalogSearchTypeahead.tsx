"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  trackSearchSuggestionClick,
  trackSearchSuggestionRequest,
} from "@/lib/analytics";

type Suggestion = { slug: string; name: string; minPrice: number };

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
  const [items, setItems] = useState<Suggestion[]>([]);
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
      const data = (await res.json()) as { suggestions?: Suggestion[] };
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
    <form
      ref={wrapRef}
      onSubmit={submitSearch}
      className={
        isHeader
          ? "relative flex min-w-0 flex-1 items-center max-[379px]:w-11 max-[379px]:flex-none"
          : "relative w-full"
      }
    >
      <label htmlFor={inputId} className="sr-only">
        Search catalog
      </label>
      {!isHeader ? (
        <Search
          className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-on-surface-variant"
          aria-hidden="true"
        />
      ) : null}
      <input
        id={inputId}
        type="search"
        aria-label="Search products"
        value={q}
        onChange={(e) => {
          setItems([]);
          setActiveIndex(-1);
          setSuggestionError(false);
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        role="combobox"
        aria-busy={loading}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={resultsId}
        aria-activedescendant={
          activeIndex >= 0
            ? `${resultsId}-suggestion-${activeIndex}`
            : undefined
        }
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
        placeholder="Search products…"
        maxLength={80}
        autoComplete="off"
        className={
          isHeader
            ? "min-h-11 min-w-0 flex-1 rounded-l-md border-0 bg-white px-3 text-sm text-primary outline-none placeholder:text-on-surface-variant/65 focus:ring-2 focus:ring-on-primary/60 sm:px-4 max-[379px]:sr-only"
            : "w-full rounded-lg border border-outline-variant/30 bg-surface-container-lowest py-3 pl-10 pr-4 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/70 hover:border-outline focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
        }
      />
      {isHeader ? (
        <Button
          type="submit"
          variant="secondary"
          size="icon"
          aria-label="Search"
          className="h-11 w-11 shrink-0 rounded-l-none rounded-r-md max-[379px]:rounded-l-md"
        >
          <Search className="size-5" aria-hidden="true" />
        </Button>
      ) : null}
      {loading ? (
        <p
          className={
            isHeader
              ? "absolute left-0 top-full z-30 mt-1 whitespace-nowrap rounded-md bg-white px-3 py-2 text-[10px] text-on-surface-variant shadow-lg"
              : "mt-1 text-[10px] text-on-surface-variant"
          }
        >
          Searching…
        </p>
      ) : null}
      {!loading && open && suggestionError ? (
        <p
          className={
            isHeader
              ? "absolute left-0 top-full z-30 mt-1 max-w-[min(24rem,calc(100vw - 2rem))] rounded-md bg-white px-3 py-2 text-xs text-error shadow-lg"
              : "mt-1 text-xs text-error"
          }
          role="status"
        >
          Search suggestions are temporarily unavailable. Press Enter to view
          catalog results.
        </p>
      ) : null}
      {!loading &&
      open &&
      !suggestionError &&
      q.trim().length >= 2 &&
      items.length === 0 ? (
        <p
          className={
            isHeader
              ? "absolute left-0 top-full z-30 mt-1 max-w-[min(24rem,calc(100vw - 2rem))] rounded-md bg-white px-3 py-2 text-xs text-on-surface-variant shadow-lg"
              : "mt-1 text-xs text-on-surface-variant"
          }
          role="status"
        >
          No matching products yet. Press Enter to view all catalog results.
        </p>
      ) : null}
      {open && items.length > 0 ? (
        <ul
          id={resultsId}
          className="absolute left-0 top-full z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-outline-variant/20 bg-white py-1 shadow-lg"
          role="listbox"
        >
          {items.map((it, index) => (
            <li
              key={it.slug}
              id={`${resultsId}-suggestion-${index}`}
              role="option"
              aria-selected={index === activeIndex}
            >
              <Link
                href={`/shop/${it.slug}`}
                className={`block px-3 py-2 text-sm text-on-surface hover:bg-surface-container-low ${index === activeIndex ? "bg-surface-container-low" : ""}`}
                onClick={() => {
                  trackSearchSuggestionClick({
                    position: index,
                    resultCount: items.length,
                  });
                  setOpen(false);
                }}
                onMouseEnter={() => setActiveIndex(index)}
              >
                <span className="font-medium text-primary">{it.name}</span>
                <span className="ml-2 text-xs text-on-surface-variant">
                  PHP {it.minPrice.toLocaleString("en-PH")}
                </span>
              </Link>
            </li>
          ))}
          <li className="border-t border-outline-variant/15">
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-primary hover:bg-surface-container-low"
              onClick={() => {
                router.push(buildShopUrl(q));
                setOpen(false);
              }}
            >
              View all results for &quot;{q.trim()}&quot;
            </button>
          </li>
        </ul>
      ) : null}
    </form>
  );
}
