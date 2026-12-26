"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { getHttpErrorCopy } from "@/lib/http-error-copy";

gsap.registerPlugin(ScrollTrigger);

type HttpErrorPageProps = {
  code: number;
  title?: string;
  description?: string;
  onRetry?: () => void;
  compact?: boolean;
  fullPage?: boolean;
  mainContentId?: string | false;
};

export function HttpErrorPage({
  code,
  title: titleOverride,
  description: descriptionOverride,
  onRetry,
  compact = false,
  fullPage = true,
  mainContentId = "main-content",
}: HttpErrorPageProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const copy = getHttpErrorCopy(code);
  const title = titleOverride ?? copy?.title ?? "Error";
  const description =
    descriptionOverride ??
    copy?.description ??
    "Something went wrong. Try again later.";

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ScrollTrigger.refresh();
      return;
    }
    const element = shellRef.current;
    if (!element) return;
    requestAnimationFrame(() => ScrollTrigger.refresh());
    gsap.fromTo(
      element,
      { autoAlpha: 0.88, y: 14 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.45,
        ease: "power2.out",
        overwrite: "auto",
      },
    );
  }, [code, title, description]);

  return (
    <div ref={shellRef} className="min-w-0">
      <main
        id={mainContentId || undefined}
        className={`storefront-page-shell flex flex-col justify-center overflow-hidden border-y border-outline-variant/20 ${fullPage ? "min-h-[100dvh]" : "min-h-[min(72vh,680px)]"}`}
      >
        <div className="mx-auto w-full max-w-5xl px-6 py-20 sm:px-10 sm:py-28 lg:px-16">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-outline-variant/25 py-3 text-xs font-bold uppercase tracking-[0.2em] text-on-surface-variant">
              <span className="font-mono text-primary">HTTP {code}</span>
              <span
                aria-hidden="true"
                className="h-1 w-1 rounded-full bg-outline-variant"
              />
              <span>Store status</span>
            </div>

            <section
              aria-labelledby="http-error-title"
              className="mt-10 sm:mt-14"
            >
              <p className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-on-surface-variant">
                Universal Music Store
              </p>
              <h1
                id="http-error-title"
                className="mt-4 max-w-2xl font-headline text-4xl font-bold leading-[0.98] tracking-[-0.04em] text-primary sm:text-6xl lg:text-7xl"
              >
                {title}
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-on-surface-variant sm:text-lg">
                {description}
              </p>
            </section>

            {!compact ? (
              <nav
                aria-label="Error recovery"
                className="mt-10 flex flex-wrap items-center gap-3"
              >
                {onRetry ? (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 text-sm font-bold text-on-primary transition-transform duration-150 ease-out hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:translate-y-0"
                  >
                    Try again
                  </button>
                ) : null}
                {code === 401 || code === 403 ? (
                  <Link
                    href="/login"
                    className="inline-flex min-h-12 items-center justify-center rounded-md border border-outline-variant/40 px-6 text-sm font-bold text-primary transition-colors hover:border-primary hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    Sign in
                  </Link>
                ) : null}
                <Link
                  href="/"
                  className="inline-flex min-h-12 items-center justify-center rounded-md border border-outline-variant/40 px-6 text-sm font-bold text-primary transition-colors hover:border-primary hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Back to home
                </Link>
                <Link
                  href="/shop"
                  className="inline-flex min-h-12 items-center justify-center rounded-md px-3 text-sm font-bold text-on-surface-variant underline decoration-outline-variant underline-offset-4 transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Visit the shop
                </Link>
              </nav>
            ) : (
              <Link
                href="/"
                className="mt-10 inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 text-sm font-bold text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Back to home
              </Link>
            )}

            {!compact ? (
              <div className="mt-16 grid max-w-3xl gap-6 border-t border-outline-variant/25 pt-6 text-sm sm:grid-cols-3 sm:gap-8">
                <div>
                  <p className="font-bold text-primary">Try again</p>
                  <p className="mt-2 leading-6 text-on-surface-variant">
                    The issue may clear on a fresh request.
                  </p>
                </div>
                <div>
                  <p className="font-bold text-primary">Find your way back</p>
                  <p className="mt-2 leading-6 text-on-surface-variant">
                    Return home or continue browsing the shop.
                  </p>
                </div>
                <div>
                  <p className="font-bold text-primary">Still stuck?</p>
                  <p className="mt-2 leading-6 text-on-surface-variant">
                    Contact the store team for help.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
