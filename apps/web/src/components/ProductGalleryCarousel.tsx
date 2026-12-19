"use client";

import type { ProductGallerySlide } from "@universal-music-store/types";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  effectiveGallerySlideKind,
  urlLooksLikeRasterImage,
  youtubeEmbedUrlAutoplay,
  youtubeThumbnailUrl,
} from "@/lib/product-media";
import {
  isKnownUnavailableExternalImage,
  shouldUnoptimizeImage,
} from "@/lib/image-helpers";
import { ProductImageZoom } from "./ProductImageZoom";

function VideoSlide({ url, title }: { url: string; title: string }) {
  if (urlLooksLikeRasterImage(url)) {
    return (
      <ProductImageZoom
        src={url}
        alt={title}
        sizes="(max-width: 1024px) 100vw, (max-width: 1536px) 50vw, 46vw"
        priority={false}
      />
    );
  }
  const yt = youtubeEmbedUrlAutoplay(url);
  if (yt) {
    return (
      <div className="relative h-full min-h-[inherit] w-full bg-black">
        <iframe
          title={`${title} video`}
          src={yt}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    );
  }
  return <HostedVideoPlayer url={url} title={title} />;
}

/** Direct file or Supabase URL: use HTML5 video. Fallback only if load fails (wrong URL or CORS). */
function HostedVideoPlayer({ url, title }: { url: string; title: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 bg-surface-container-high p-6 text-center">
        <p className="text-sm text-on-surface-variant">
          This clip could not play inline. Open it in a new tab.
        </p>
        <a
          href={url}
          className="font-medium text-primary underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open link
        </a>
      </div>
    );
  }
  return (
    <video
      title={title}
      controls
      autoPlay
      muted
      playsInline
      loop
      className="h-full w-full object-contain"
      src={url}
      onError={() => setBroken(true)}
    />
  );
}

function GalleryVideoThumbnail({ url }: { url: string }) {
  const poster = youtubeThumbnailUrl(url);
  const [posterFailed, setPosterFailed] = useState(false);
  const [thumbBroken, setThumbBroken] = useState(false);

  if (urlLooksLikeRasterImage(url)) {
    return (
      isKnownUnavailableExternalImage(url) ? (
        <div className="h-full w-full bg-gradient-to-br from-surface-container-high via-surface-container-low to-surface-container-high" />
      ) : (
        <Image
          src={url}
          alt=""
          fill
          sizes="80px"
          className="object-cover"
          unoptimized={shouldUnoptimizeImage(url)}
        />
      )
    );
  }
  if (poster && !posterFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote YouTube poster; not in Next image remotePatterns
      <img
        src={poster}
        alt=""
        className="h-full w-full object-cover"
        onError={() => setPosterFailed(true)}
      />
    );
  }
  if (youtubeEmbedUrlAutoplay(url)) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-black px-1 text-center">
        <span className="material-symbols-outlined text-lg text-white" aria-hidden>
          play_circle
        </span>
        <span className="text-[9px] font-semibold uppercase tracking-wide text-white/90">
          Video
        </span>
      </div>
    );
  }
  if (thumbBroken) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-surface-container-high px-0.5 text-center">
        <span className="material-symbols-outlined text-base text-on-surface-variant" aria-hidden>
          play_circle
        </span>
      </div>
    );
  }
  return (
    <video
      src={url}
      muted
      playsInline
      preload="metadata"
      className="h-full w-full object-cover"
      aria-hidden
      onError={() => setThumbBroken(true)}
    />
  );
}

export function ProductGalleryCarousel({
  slides,
  productName,
}: {
  slides: ProductGallerySlide[];
  productName: string;
}) {
  const [active, setActive] = useState(0);
  const count = slides.length;
  const safe = count ? Math.min(active, count - 1) : 0;
  const slide = slides[safe];

  const go = useCallback(
    (dir: -1 | 1) => {
      if (!count) return;
      setActive((i) => (i + dir + count) % count);
    },
    [count],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        target?.closest("input, textarea, select, [contenteditable=\"true\"]")
      ) {
        return;
      }
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  if (!count) {
    return (
      <div className="relative aspect-[4/5] w-full rounded-2xl border border-outline-variant/20 bg-surface-container-low" />
    );
  }

  return (
    <section
      className="space-y-3"
      aria-roledescription="carousel"
      aria-label={`${productName} product media`}
    >
      <div className="relative overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-low shadow-sm">
        <div className="relative aspect-[2/3] w-full">
          {slide && effectiveGallerySlideKind(slide) === "image" ? (
            isKnownUnavailableExternalImage(slide.url) ? (
              <div className="flex h-full w-full items-center justify-center bg-surface-container-high p-8 text-center text-sm text-on-surface-variant">
                <div>
                  <p className="font-medium text-on-surface">Product image coming soon</p>
                  <p className="mt-1">More views will appear here when available.</p>
                </div>
              </div>
            ) : (
              <ProductImageZoom
                src={slide.url}
                alt={"altText" in slide && slide.altText ? slide.altText : productName}
                sizes="(max-width: 1024px) 100vw, (max-width: 1536px) 50vw, 46vw"
                priority={safe === 0}
              />
            )
          ) : slide && effectiveGallerySlideKind(slide) === "video" ? (
            <VideoSlide key={slide.url} url={slide.url} title={productName} />
          ) : null}
        </div>
        {count > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className="absolute left-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-outline-variant/20 bg-surface-container-lowest/90 text-primary shadow-sm transition-[transform,background-color] duration-200 hover:scale-105 hover:bg-surface-container-lowest active:scale-95"
              aria-label="Previous image or video"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="absolute right-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-outline-variant/20 bg-surface-container-lowest/90 text-primary shadow-sm transition-[transform,background-color] duration-200 hover:scale-105 hover:bg-surface-container-lowest active:scale-95"
              aria-label="Next image or video"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
            <p className="sr-only" role="status" aria-live="polite">
              Slide {safe + 1} of {count}
            </p>
          </>
        ) : null}
      </div>
      {count > 1 ? (
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Gallery thumbnails"
        >
          {slides.map((s, idx) => (
            <button
              key={`${s.kind}-${s.url}`}
              type="button"
              role="tab"
              aria-selected={idx === safe}
              aria-label={
                effectiveGallerySlideKind(s) === "image"
                  ? `Image ${idx + 1}`
                  : `Video ${idx + 1}`
              }
              onClick={() => setActive(idx)}
              className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-surface-container-highest transition-[border-color,opacity,transform] duration-200 ${
                idx === safe
                  ? "border-primary ring-1 ring-primary"
                  : "border-transparent opacity-90 hover:opacity-100"
              }`}
            >
              {effectiveGallerySlideKind(s) === "image" ? (
                isKnownUnavailableExternalImage(s.url) ? (
                  <div className="flex h-full w-full items-center justify-center bg-surface-container-high text-[9px] font-medium text-on-surface-variant">
                    Unavailable
                  </div>
                ) : (
                  <Image
                    src={s.url}
                    alt=""
                    fill
                    sizes="80px"
                    className="object-cover"
                    unoptimized={shouldUnoptimizeImage(s.url)}
                  />
                )
              ) : (
                <GalleryVideoThumbnail url={s.url} />
              )}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
