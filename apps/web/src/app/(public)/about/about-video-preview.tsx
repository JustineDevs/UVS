"use client";

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Maximize2, Play, X } from "lucide-react";

type ExpandableScreenContextValue = {
  isExpanded: boolean;
  expand: () => void;
  collapse: () => void;
  triggerRadius: string;
  contentRadius: string;
  animationDuration: number;
};

const ExpandableScreenContext =
  createContext<ExpandableScreenContextValue | null>(null);

function useExpandableScreen() {
  const context = useContext(ExpandableScreenContext);
  if (!context)
    throw new Error(
      "ExpandableScreen components must be used inside ExpandableScreen",
    );
  return context;
}

function ExpandableScreen({
  children,
  defaultExpanded = false,
  triggerRadius = "12px",
  contentRadius = "12px",
  animationDuration = 220,
}: {
  children: ReactNode;
  defaultExpanded?: boolean;
  layoutId?: string;
  triggerRadius?: string;
  contentRadius?: string;
  animationDuration?: number;
}) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const expand = useCallback(() => {
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    setIsExpanded(true);
  }, []);
  const collapse = useCallback(() => setIsExpanded(false), []);

  useEffect(() => {
    if (!isExpanded) {
      previouslyFocusedRef.current?.focus();
      previouslyFocusedRef.current = null;
      return;
    }

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        collapse();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [isExpanded]);

  return (
    <ExpandableScreenContext.Provider
      value={useMemo(() => ({
        isExpanded,
        expand,
        collapse,
        triggerRadius,
        contentRadius,
        animationDuration,
      }), [animationDuration, collapse, contentRadius, expand, isExpanded, triggerRadius])}
    >
      {children}
    </ExpandableScreenContext.Provider>
  );
}

function ExpandableScreenTrigger({
  children,
  ariaLabel,
}: {
  children: ReactNode;
  ariaLabel: string;
}) {
  const { isExpanded, expand, triggerRadius } = useExpandableScreen();
  if (isExpanded) return null;

  return (
    <button
      type="button"
      onClick={expand}
      className="relative block w-full cursor-zoom-in text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
      style={{ borderRadius: triggerRadius }}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}

function ExpandableScreenContent({
  children,
  ariaLabel,
}: {
  children: ReactNode;
  ariaLabel: string;
}) {
  const { isExpanded, collapse, contentRadius, animationDuration } =
    useExpandableScreen();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isExpanded)
      window.requestAnimationFrame(() => closeRef.current?.focus());
  }, [isExpanded]);

  if (!isExpanded) return null;

  const content = (
    <div
      className="fixed inset-0 z-[100] flex h-dvh w-dvw items-center justify-center overflow-hidden bg-primary/80 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) collapse();
      }}
    >
      <div
        className="relative flex max-h-full w-full max-w-6xl overflow-hidden bg-black shadow-2xl"
        style={{
          borderRadius: contentRadius,
          animation: `expandable-screen-in ${animationDuration}ms ease-out both`,
        }}
      >
        {children}
        <button
          ref={closeRef}
          type="button"
          onClick={collapse}
          className="absolute right-3 top-3 z-10 flex size-10 items-center justify-center rounded-full bg-primary/80 text-on-primary shadow-lg backdrop-blur-sm transition-colors hover:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-primary/70"
          aria-label="Close fullscreen video"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return typeof document === "undefined"
    ? null
    : createPortal(content, document.body);
}

type AboutVideoPreviewProps = {
  title: string;
  description: string;
  src: string;
  poster: string;
};

export function AboutVideoPreview({
  title,
  description,
  src,
  poster,
}: AboutVideoPreviewProps) {
  return (
    <ExpandableScreen
      layoutId={`about-video-${title}`}
      triggerRadius="12px"
      contentRadius="12px"
    >
      <article className="group border-b border-outline-variant/20 last:border-b-0">
        <ExpandableScreenTrigger ariaLabel={`Open ${title} video fullscreen`}>
          <div className="relative">
            <video
              className="block aspect-video w-full bg-primary object-cover transition-transform duration-500 ease-out group-hover:scale-[1.01]"
              muted
              loop
              autoPlay
              playsInline
              preload="metadata"
              poster={poster}
              src={src}
              aria-label={title}
            />
            <span className="absolute inset-0 flex items-center justify-center bg-primary/0 transition-colors duration-300 group-hover:bg-primary/20">
              <span className="flex size-14 items-center justify-center rounded-full bg-on-primary text-primary opacity-90 shadow-lg transition-transform duration-300 group-hover:scale-105">
                <Play className="ml-1 size-6 fill-current" aria-hidden="true" />
              </span>
            </span>
            <span className="absolute bottom-4 right-4 flex size-9 items-center justify-center rounded-full bg-primary/80 text-on-primary backdrop-blur-sm">
              <Maximize2 className="size-4" aria-hidden="true" />
            </span>
          </div>
        </ExpandableScreenTrigger>
        <div className="p-6 sm:p-8">
          <h3 className="font-headline text-xl font-bold text-primary sm:text-2xl">
            {title}
          </h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-on-surface-variant">
            {description}
          </p>
        </div>
      </article>

      <ExpandableScreenContent ariaLabel={`${title} video`}>
        <video
          className="block max-h-[calc(100dvh - 3rem)] w-full object-contain"
          controls
          autoPlay
          muted
          playsInline
          preload="auto"
          poster={poster}
          src={src}
          aria-label={title}
        />
      </ExpandableScreenContent>
    </ExpandableScreen>
  );
}
