"use client";

import { animate } from "animejs";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { useCart } from "@/context/CartContext";
import { IconBag } from "./NavActionIcons";

function itemLabel(count: number): string {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

export function CartNavLink() {
  const { lines, isHydrating } = useCart();
  const count = lines.reduce((total, line) => total + line.quantity, 0);
  const previousCount = useRef(count);
  const hasHydrated = useRef(false);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  useEffect(() => {
    if (isHydrating) return;
    if (!hasHydrated.current) {
      hasHydrated.current = true;
      previousCount.current = count;
      return;
    }
    if (count <= previousCount.current) {
      previousCount.current = count;
      return;
    }

    previousCount.current = count;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const animation = animate([linkRef.current, badgeRef.current].filter(Boolean), {
      scale: [1, 1.1, 1],
      duration: 420,
      ease: "out(3)",
    });

    return () => {
      animation.pause();
    };
  }, [count, isHydrating]);

  return (
    <div className="group relative max-[379px]:hidden">
      <Link
        ref={linkRef}
        href="/cart"
        data-testid="nav-cart"
        aria-describedby={tooltipId}
        aria-label={`Shopping bag${count ? `, ${itemLabel(count)}` : ""}`}
        className="grid min-h-11 min-w-11 place-items-center text-on-primary transition-[color,transform] duration-150 hover:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-primary"
      >
        <span className="relative inline-flex">
          <IconBag />
          {count > 0 ? (
            <span
              ref={badgeRef}
              aria-hidden="true"
              className="absolute -right-3 -top-2.5 grid min-h-5 min-w-5 place-items-center rounded-full bg-orange-500 px-1 text-[10px] font-bold leading-none text-black"
            >
              {count}
            </span>
          ) : null}
        </span>
      </Link>
      <span
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none absolute right-0 top-full z-20 mt-2 w-max max-w-48 rounded-md bg-surface-container-lowest px-3 py-2 text-xs font-medium text-primary opacity-0 shadow-lg ring-1 ring-outline-variant/20 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {count ? `${itemLabel(count)} in your bag` : "Your bag is empty"}
      </span>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {count ? `${itemLabel(count)} in your bag.` : "Your bag is empty."}
      </span>
    </div>
  );
}
