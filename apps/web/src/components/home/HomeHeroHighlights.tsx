import { Check } from "lucide-react";
import type { Product } from "@universal-music-store/types";
import { getProductStarterKit } from "@/components/ProductStarterKit";

export function HomeHeroHighlights({ product }: { product?: Product }) {
  const starterKit = product ? getProductStarterKit(product) : [];
  const kitItems = starterKit.length
    ? starterKit
    : ["Bag", "Capo", "Cable wire", "Allen wrench", "Pick", "String set", "Chord guide"];
  const productHighlights = [
    "With truss rod (adjustable neck)",
    "Electric acoustic (ready for an amplifier)",
  ];
  return (
    <div className="flex h-full flex-col justify-center bg-orange-500 px-5 py-6 sm:px-7 lg:px-8">
      <p className="mb-3 font-mono text-[0.65rem] font-bold uppercase tracking-[0.2em] text-black">
        Product features
      </p>
      <ul className="space-y-2">
        {productHighlights.map((highlight) => (
          <li key={highlight} className="flex items-start gap-2 text-sm font-medium text-black">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-black" strokeWidth={3} />
            <span>{highlight}</span>
          </li>
        ))}
      </ul>
      <div className="my-5 border-t border-black/25" aria-hidden="true" />
      <p className="mb-3 font-mono text-[0.65rem] font-bold uppercase tracking-[0.2em] text-black">
        Complete starter kit included
      </p>
      <ul className="grid grid-cols-1 gap-y-2 sm:grid-cols-2 sm:gap-x-4">
        {kitItems.map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm font-medium text-black">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-black" strokeWidth={3} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
