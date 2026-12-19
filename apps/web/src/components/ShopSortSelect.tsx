"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@universal-music-store/ui";

type Props = {
  value: string;
  category?: string;
  type?: string;
  finish?: string;
  brand?: string;
  pickupConfig?: string;
  bodyWood?: string;
  condition?: string;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
};

const SORT_LABELS: Record<string, string> = {
  newest: "Newest first",
  name_asc: "Name A–Z",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
};

export function ShopSortSelect({
  value,
  category,
  type,
  finish,
  brand,
  pickupConfig,
  bodyWood,
  condition,
  minPrice,
  maxPrice,
  search,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function apply(sort: string) {
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (type) params.set("type", type);
    if (finish) params.set("finish", finish);
    if (brand) params.set("brand", brand);
    if (pickupConfig) params.set("pickupConfig", pickupConfig);
    if (bodyWood) params.set("bodyWood", bodyWood);
    if (condition) params.set("condition", condition);
    if (minPrice != null && Number.isFinite(minPrice)) {
      params.set("minPrice", String(minPrice));
    }
    if (maxPrice != null && Number.isFinite(maxPrice)) {
      params.set("maxPrice", String(maxPrice));
    }
    if (search?.trim()) params.set("q", search.trim());
    if (sort && sort !== "newest") params.set("sort", sort);
    startTransition(() => {
      router.push(`/shop?${params.toString()}`);
    });
  }

  return (
    <div className="flex w-full items-center gap-3 sm:w-auto">
      <Label
        htmlFor="shop-sort"
        variant="form"
        className="shrink-0 font-label text-xs text-on-surface-variant"
      >
        Sort by
      </Label>
      <Select value={value} disabled={pending} onValueChange={(v) => apply(v)}>
        <SelectTrigger id="shop-sort" aria-label="Sort products">
          <SelectValue placeholder={SORT_LABELS[value] ?? "Sort"} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="newest">{SORT_LABELS.newest}</SelectItem>
          <SelectItem value="name_asc">{SORT_LABELS.name_asc}</SelectItem>
          <SelectItem value="price_asc">{SORT_LABELS.price_asc}</SelectItem>
          <SelectItem value="price_desc">{SORT_LABELS.price_desc}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
