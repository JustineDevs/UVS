"use client";

import { Button } from "@universal-music-store/ui";
import { ArrowRight, ShoppingCart } from "lucide-react";
import type { Ref } from "react";
import { HomeHeroPricingCard } from "@/components/home/HomeHeroPricingCard";
import { HomeHeroFreebies } from "@/components/home/HomeHeroFreebies";

type HomeHeroLeadProps = {
  title: string;
  lead: string;
  leadClassName: string;
  titleClassName?: string;
  ctaLabel?: string;
  price?: number;
  includedItems?: string[];
  disabled: boolean;
  onCta: () => void;
  ctaRef: Ref<HTMLButtonElement>;
};

export function HomeHeroLead({
  title,
  lead,
  leadClassName,
  titleClassName = "text-primary",
  ctaLabel = "Order Now",
  price,
  includedItems = [],
  disabled,
  onCta,
  ctaRef,
}: HomeHeroLeadProps) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="min-w-0">
        <h1
          data-cms-id="home-hero-title"
          data-uvs-id="home-hero-title"
          data-cms-label="Hero title"
          className={`mb-5 max-w-xl font-headline text-4xl font-extrabold leading-[0.98] tracking-[-0.03em] ${titleClassName} sm:text-5xl`}
        >
          {title}
        </h1>
        <p
          data-cms-id="home-hero-lead"
          data-uvs-id="home-hero-lead"
          data-cms-label="Supporting text"
          className={`mb-0 ${leadClassName}`}
        >
          {lead}
        </p>
        {includedItems.length ? (
          <p className="mt-3 text-xs font-bold uppercase tracking-[0.16em] text-on-surface-variant">
            Start playing sooner · {includedItems.length} essentials included
          </p>
        ) : null}
      </div>
      <div className="mt-8 flex w-full min-w-0 flex-wrap items-end justify-start gap-x-4 gap-y-4 max-[379px]:flex-col max-[379px]:items-stretch">
        {price != null ? <HomeHeroPricingCard price={price} /> : null}
        <div className="flex min-w-0 max-[379px]:w-full">
          <Button
            ref={ctaRef}
            type="button"
            onClick={onCta}
            disabled={disabled}
            className="inline-flex w-fit max-w-max min-w-0 rounded-[999px] bg-orange-500 px-6 py-3 pr-1 text-base font-semibold text-white shadow-md shadow-black/20 transition-transform hover:-translate-y-0.5 hover:bg-orange-600 max-[379px]:w-full max-[379px]:max-w-full max-[379px]:justify-center max-[379px]:px-3 max-[379px]:pr-2"
          >
            <ShoppingCart aria-hidden="true" className="mr-2 size-5" />
            <span data-cms-id="home-hero-cta" data-uvs-id="home-hero-cta" data-cms-label="Primary action">
              {ctaLabel}
            </span>
            <span aria-hidden="true" className="ml-3 inline-grid size-8 place-items-center rounded-lg bg-transparent text-white max-[379px]:ml-1">
              <ArrowRight className="size-4" />
            </span>
          </Button>
        </div>
      </div>
      <HomeHeroFreebies />
    </div>
  );
}
