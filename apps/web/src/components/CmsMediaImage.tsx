"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

type CmsMediaImageProps = ImageProps & {
  fallbackLabel?: string;
};

/** Keeps persisted CMS media failures inside the block's layout. */
export function CmsMediaImage({
  fallbackLabel = "Image unavailable",
  onError,
  ...props
}: CmsMediaImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        aria-label={fallbackLabel}
        data-cms-media-fallback="true"
        className="absolute inset-0 flex items-center justify-center bg-surface-container-high px-4 text-center text-xs font-semibold uppercase tracking-[0.16em] text-on-surface-variant"
        role="img"
      >
        {fallbackLabel}
      </div>
    );
  }

  return (
    <Image
      {...props}
      onError={(event) => {
        setFailed(true);
        onError?.(event);
      }}
    />
  );
}
