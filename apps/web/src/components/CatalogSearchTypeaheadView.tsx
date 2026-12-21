"use client";

import type { FormEvent, KeyboardEvent, RefObject } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export type CatalogSearchSuggestion = {
  slug: string;
  name: string;
  minPrice: number;
};

type Props = {
  wrapRef: RefObject<HTMLFormElement | null>;
  inputId: string;
  resultsId: string;
  isHeader: boolean;
  query: string;
  open: boolean;
  items: CatalogSearchSuggestion[];
  activeIndex: number;
  loading: boolean;
  suggestionError: boolean;
  onSubmit: (_event: FormEvent<HTMLFormElement>) => void;
  onQueryChange: (_value: string) => void;
  onFocus: () => void;
  onKeyDown: (_event: KeyboardEvent<HTMLInputElement>) => void;
  onSuggestionClick: (_index: number) => void;
  onSuggestionHover: (_index: number) => void;
  onViewAll: () => void;
};

function feedbackClass(isHeader: boolean, kind: "loading" | "error" | "empty") {
  if (kind === "loading") {
    return isHeader
      ? "absolute left-0 top-full z-30 mt-1 whitespace-nowrap rounded-md bg-white px-3 py-2 text-[10px] text-on-surface-variant shadow-lg"
      : "mt-1 text-[10px] text-on-surface-variant";
  }
  return isHeader
    ? "absolute left-0 top-full z-30 mt-1 max-w-[min(24rem,calc(100vw - 2rem))] rounded-md bg-white px-3 py-2 text-xs shadow-lg"
    : "mt-1 text-xs";
}

function CatalogSearchFeedback({
  isHeader,
  loading,
  open,
  suggestionError,
  query,
  items,
}: Pick<Props, "isHeader" | "loading" | "open" | "suggestionError" | "query" | "items">) {
  if (loading) {
    return <p className={feedbackClass(isHeader, "loading")}>Searching…</p>;
  }
  if (!open) return null;
  if (suggestionError) {
    return (
      <p className={`${feedbackClass(isHeader, "error")} text-error`} role="status">
        Search suggestions are temporarily unavailable. Press Enter to view catalog results.
      </p>
    );
  }
  if (query.trim().length >= 2 && items.length === 0) {
    return (
      <p className={`${feedbackClass(isHeader, "empty")} text-on-surface-variant`} role="status">
        No matching products yet. Press Enter to view all catalog results.
      </p>
    );
  }
  return null;
}

function CatalogSearchSuggestions({
  resultsId,
  items,
  activeIndex,
  query,
  onSuggestionClick,
  onSuggestionHover,
  onViewAll,
}: Pick<Props, "resultsId" | "items" | "activeIndex" | "query" | "onSuggestionClick" | "onSuggestionHover" | "onViewAll">) {
  if (!items.length) return null;

  return (
    <ul
      id={resultsId}
      className="absolute left-0 top-full z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-outline-variant/20 bg-white py-1 shadow-lg"
      role="listbox"
    >
      {items.map((item, index) => (
        <li
          key={item.slug}
          id={`${resultsId}-suggestion-${index}`}
          role="option"
          aria-selected={index === activeIndex}
        >
          <Link
            href={`/shop/${item.slug}`}
            className={`block px-3 py-2 text-sm text-on-surface hover:bg-surface-container-low ${index === activeIndex ? "bg-surface-container-low" : ""}`}
            onClick={() => onSuggestionClick(index)}
            onMouseEnter={() => onSuggestionHover(index)}
          >
            <span className="font-medium text-primary">{item.name}</span>
            <span className="ml-2 text-xs text-on-surface-variant">
              PHP {item.minPrice.toLocaleString("en-PH")}
            </span>
          </Link>
        </li>
      ))}
      <li className="border-t border-outline-variant/15">
        <button
          type="button"
          className="w-full px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-primary hover:bg-surface-container-low"
          onClick={onViewAll}
        >
          View all results for &quot;{query.trim()}&quot;
        </button>
      </li>
    </ul>
  );
}

export function CatalogSearchTypeaheadView({
  wrapRef,
  inputId,
  resultsId,
  isHeader,
  query,
  open,
  items,
  activeIndex,
  loading,
  suggestionError,
  onSubmit,
  onQueryChange,
  onFocus,
  onKeyDown,
  onSuggestionClick,
  onSuggestionHover,
  onViewAll,
}: Props) {
  return (
    <form
      ref={wrapRef}
      onSubmit={onSubmit}
      className={
        isHeader
          ? "relative flex min-w-0 flex-1 items-center max-[379px]:w-11 max-[379px]:flex-none"
          : "relative w-full"
      }
    >
      <label htmlFor={inputId} className="sr-only">Search catalog</label>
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
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onFocus={onFocus}
        role="combobox"
        aria-busy={loading}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={resultsId}
        aria-activedescendant={
          activeIndex >= 0 ? `${resultsId}-suggestion-${activeIndex}` : undefined
        }
        onKeyDown={onKeyDown}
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
      <CatalogSearchFeedback
        isHeader={isHeader}
        loading={loading}
        open={open}
        suggestionError={suggestionError}
        query={query}
        items={items}
      />
      {open ? (
        <CatalogSearchSuggestions
          resultsId={resultsId}
          items={items}
          activeIndex={activeIndex}
          query={query}
          onSuggestionClick={onSuggestionClick}
          onSuggestionHover={onSuggestionHover}
          onViewAll={onViewAll}
        />
      ) : null}
    </form>
  );
}
