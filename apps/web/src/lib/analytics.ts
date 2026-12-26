"use client";

type VaFn = (_action: string, _data?: Record<string, unknown>) => void;
type GtagFn = (..._args: unknown[]) => void;
type FbqFn = (..._args: unknown[]) => void;

function va(): VaFn | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { va?: VaFn }).va;
}

function fireGtag(...args: unknown[]): void {
  if (typeof window === "undefined") return;
  const g = (window as Window & { gtag?: GtagFn }).gtag;
  if (typeof g === "function") g(...args);
}

function fireFbq(...args: unknown[]): void {
  if (typeof window === "undefined") return;
  const f = (window as Window & { fbq?: FbqFn }).fbq;
  if (typeof f === "function") f(...args);
}

function currencyCode(value: string | undefined): string {
  return value?.trim().toUpperCase() || "PHP";
}

export function trackProductClick(payload: { slug: string; id: string }): void {
  va()?.("event", { name: "product_click", ...payload });
}

export function trackSearchSuggestionRequest(payload: {
  queryLength: number;
  resultCount: number;
}): void {
  const data = {
    query_length: payload.queryLength,
    result_count: payload.resultCount,
  };
  va()?.("event", { name: "search_suggestion_request", ...data });
}

export function trackSearchSuggestionClick(payload: {
  position: number;
  resultCount: number;
}): void {
  const data = {
    position: payload.position,
    result_count: payload.resultCount,
  };
  va()?.("event", { name: "search_suggestion_click", ...data });
}

export function trackProductView(payload: { slug: string; id: string }): void {
  va()?.("event", { name: "product_view", ...payload });
  fireGtag("event", "view_item", { item_id: payload.id, item_name: payload.slug });
}

export function trackAddToCart(payload: {
  slug: string;
  id: string;
  variantId: string;
  price: number;
  quantity: number;
  name: string;
  currencyCode?: string;
}): void {
  const currency = currencyCode(payload.currencyCode);
  va()?.("event", { name: "add_to_cart", slug: payload.slug, variantId: payload.variantId, price: payload.price, quantity: payload.quantity });
  fireGtag("event", "add_to_cart", {
    currency,
    value: payload.price * payload.quantity,
    items: [{ item_id: payload.variantId, item_name: payload.name, price: payload.price, quantity: payload.quantity }],
  });
  fireFbq("track", "AddToCart", { content_ids: [payload.variantId], content_name: payload.name, content_type: "product", value: payload.price, currency });
}
