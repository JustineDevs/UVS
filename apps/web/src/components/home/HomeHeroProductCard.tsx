"use client";

import Image from "next/image";
import type { Product } from "@universal-music-store/types";
import { Card, CardContent } from "@universal-music-store/ui";
import { useState } from "react";
import {
  isKnownUnavailableExternalImage,
  shouldUnoptimizeImage,
} from "@/lib/image-helpers";

type HomeHeroProductCardProps = {
  product?: Product;
};

export function HomeHeroProductCard({
  product,
}: HomeHeroProductCardProps) {
  const imageUrl = product?.images.find((image) => image.imageUrl)?.imageUrl;
  const [brokenImageUrl, setBrokenImageUrl] = useState<string | null>(null);
  const imageUnavailable = imageUrl
    ? isKnownUnavailableExternalImage(imageUrl) || brokenImageUrl === imageUrl
    : false;

  return (
    <Card className="relative h-full min-h-[24rem] overflow-hidden rounded-none border-0 bg-transparent shadow-none lg:min-h-full">
      <CardContent className="relative h-full min-h-[24rem] p-0 lg:min-h-full">
        <div className="absolute inset-0 h-full min-h-[24rem] overflow-hidden bg-transparent">
          {imageUrl && !imageUnavailable ? (
            <Image
              src={imageUrl}
              alt={product?.name ?? "Best-selling product"}
              fill
              sizes="(max-width: 1024px) 100vw, 36vw"
              className="object-cover object-center"
              unoptimized={shouldUnoptimizeImage(imageUrl)}
              priority
              onError={() => setBrokenImageUrl(imageUrl)}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-surface-container-high p-5 text-center text-xs font-semibold uppercase tracking-[0.2em] text-on-surface-variant">
              Photo unavailable
            </div>
          )}
        </div>
        <div className="absolute left-4 top-4 z-10 sm:left-6 sm:top-6">
          <span className="rounded-full bg-error px-3 py-1 text-[0.65rem] font-bold uppercase tracking-[0.18em] text-on-error shadow-sm">
            Best seller
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
