"use client";

import { useState, type ReactNode } from "react";

type Props = {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
};

export function ShopFilterGroup({ title, children, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group/filter"
    >
      <summary className="mb-3 flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-bold uppercase tracking-[0.2em] text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden lg:min-h-9">
        <h2>
          {title}
        </h2>
        <span
          aria-hidden="true"
          className="ml-3 text-lg leading-none transition-transform group-open/filter:rotate-45"
        >
          +
        </span>
      </summary>
      {children}
    </details>
  );
}
