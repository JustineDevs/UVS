"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Menu, X } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";
import { Button } from "./ui/button";
import {
  isStorefrontNavLinkActive,
  scrollToSamePageHash,
  type FlatStorefrontNavItem,
} from "./StorefrontNavUtils";

export function StorefrontMobileMenu({
  items,
}: {
  items: FlatStorefrontNavItem[];
}) {
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const hydrated = useHydrated();

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) triggerRef.current?.focus();
      return;
    }
    wasOpenRef.current = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !menuRef.current) return;
      const focusable = Array.from(
        menuRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), a[href], [tabindex]:not([tabindex=\"-1\"])",
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <>
      <div className="flex min-w-0 flex-1 justify-center sm:hidden">
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls="mobile-site-menu"
          data-hydrated={hydrated ? "true" : "false"}
          data-testid="mobile-menu-trigger"
          className="inline-flex items-center gap-1 rounded px-2 py-2 text-xs font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary"
          onClick={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          Menu
          <Menu className="size-4" aria-hidden="true" />
        </Button>
      </div>

      {open ? (
        <dialog
          ref={menuRef}
          id="mobile-site-menu"
          open
          tabIndex={-1}
          aria-modal="true"
          aria-labelledby="mobile-site-menu-title"
          className="fixed inset-0 z-[60] m-0 h-dvh w-dvw max-w-none border-0 bg-black/40 p-0 sm:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <div className="ml-auto flex h-full w-[min(21rem,88vw)] flex-col overflow-y-auto overscroll-contain bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-outline-variant/20 pb-4">
              <h2 id="mobile-site-menu-title" className="font-headline text-lg font-bold text-primary">Menu</h2>
              <Button
                ref={closeRef}
                type="button"
                aria-label="Close menu"
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
              >
                <X className="size-5" aria-hidden="true" />
              </Button>
            </div>
            <nav aria-label="Mobile site navigation" className="flex flex-col gap-1 py-5">
              {items.map((item) => {
                const active = isStorefrontNavLinkActive(pathname, item.href);
                return (
                  <Link
                    key={`${item.href}-${item.label}`}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    data-testid={item.href === "/shop" ? "nav-shop" : undefined}
                    className="rounded px-3 py-3 text-sm font-semibold text-on-surface-variant outline-none hover:bg-surface-container-low hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
                    onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                      scrollToSamePageHash(event, item.href);
                      setOpen(false);
                    }}
                  >
                    {item.label}
                    {item.badge ? (
                      <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
