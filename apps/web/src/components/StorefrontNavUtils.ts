import type { CmsNavLink } from "@universal-music-store/platform-data";
import type { MouseEvent } from "react";

export type FlatStorefrontNavItem = { href: string; label: string; badge?: string };

export const DEFAULT_STOREFRONT_NAV_ITEMS: FlatStorefrontNavItem[] = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/search", label: "Search" },
  { href: "/cart", label: "Bag" },
  { href: "/account/profile", label: "Account" },
];

export function isStorefrontNavLinkActive(pathname: string, href: string): boolean {
  const url = new URL(href, "https://uvs.local");
  if (url.pathname === "/") return pathname === "/";
  return pathname === url.pathname || pathname.startsWith(`${url.pathname}/`);
}

export function scrollToSamePageHash(
  event: MouseEvent<HTMLAnchorElement>,
  href: string,
) {
  if (typeof window === "undefined" || !href.includes("#")) return;
  const url = new URL(href, window.location.href);
  if (
    url.origin !== window.location.origin ||
    url.pathname !== window.location.pathname ||
    !url.hash
  ) return;
  const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
  if (!target) return;
  event.preventDefault();
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
  target.scrollIntoView({ behavior, block: "start" });
  window.history.replaceState(null, "", url.hash);
}

export function flattenMobileNavItems(
  items: CmsNavLink[],
  seen = new Set<string>(),
): FlatStorefrontNavItem[] {
  return items.flatMap((link) => {
    const key = `${link.href}\u0000${link.label}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const current: FlatStorefrontNavItem = { href: link.href, label: link.label, badge: link.badge };
    const children = link.children ? flattenMobileNavItems(link.children, seen) : [];
    const featured = link.featured
      ? flattenMobileNavItems([{ href: link.featured.href, label: link.featured.label }], seen)
      : [];
    return [current, ...children, ...featured];
  });
}
