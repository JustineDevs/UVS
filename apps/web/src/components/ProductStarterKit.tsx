import { Check } from "lucide-react";
import type { Product } from "@universal-music-store/types";

export function getProductStarterKit(product: Product): string[] {
  const values =
    product.trustContent?.includedAccessories ??
    product.guitarSpecs?.includedAccessories ??
    [];
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))];
}

export function ProductStarterKit({
  product,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const items = getProductStarterKit(product);
  if (!items.length) return null;

  return (
    <section
      className={compact ? "space-y-2" : "rounded-2xl bg-surface-container-low p-4"}
      aria-labelledby={`${product.id}-starter-kit`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={`${product.id}-starter-kit`} className="text-sm font-bold text-primary">
          Included with this {product.category?.toLowerCase().includes("guitar") ? "guitar" : "order"}
        </h2>
        <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.16em] text-on-surface-variant">
          {items.length} essentials
        </span>
      </div>
      <StarterKitItems items={items} />
    </section>
  );
}

export function StarterKitItems({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Included starter kit items">
      {items.map((item) => (
        <li key={item} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1.5 text-xs font-medium text-on-surface-variant">
          <Check aria-hidden="true" className="size-3.5 text-primary" strokeWidth={2.5} />
          {item}
        </li>
      ))}
    </ul>
  );
}
