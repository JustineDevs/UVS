import { useEffect, useMemo, useRef, useState } from "react";
import { animate, stagger } from "animejs";
import type { StorefrontCmsPage } from "./storefront-cms-pages";

export type BuilderPage = {
  id: string;
  title: string;
  slug: string;
  status: string;
};

const normalizeSlug = (slug: string) =>
  slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();

const normalizedQuery = (query: string) => query.trim().toLowerCase();

export function filterCmsBuilderPages(
  pages: BuilderPage[],
  query: string,
): BuilderPage[] {
  const normalized = normalizedQuery(query);
  if (!normalized) return pages;
  return pages.filter((page) =>
    `${page.title} ${page.slug}`.toLowerCase().includes(normalized),
  );
}

export function filterCmsStorefrontPages(
  pages: StorefrontCmsPage[],
  editablePages: BuilderPage[],
  query: string,
): StorefrontCmsPage[] {
  const normalized = normalizedQuery(query);
  const editableSlugs = new Set(editablePages.map((page) => normalizeSlug(page.slug)));

  return pages.filter(
    (page) =>
      !editableSlugs.has(normalizeSlug(page.slug)) &&
      (!normalized || `${page.title} ${page.slug}`.toLowerCase().includes(normalized)),
  );
}

export function cmsPageListSignature(
  pages: BuilderPage[],
  storefrontPages: StorefrontCmsPage[],
): string {
  return pages.map((page) => `${page.id}:${page.slug}`).join("|") +
    `|${storefrontPages.length}`;
}

export function cmsAvailablePageCount(
  pages: BuilderPage[],
  storefrontPages: StorefrontCmsPage[],
): number {
  return pages.length + filterCmsStorefrontPages(storefrontPages, pages, "").length;
}

export function useCmsPageNavigation({
  pages,
  storefrontPages,
  currentPageId,
}: {
  pages: BuilderPage[];
  storefrontPages: StorefrontCmsPage[];
  currentPageId?: string;
}) {
  const [pageMenuOpen, setPageMenuOpen] = useState(false);
  const [pageQuery, setPageQuery] = useState("");
  const pageListRef = useRef<HTMLDivElement>(null);
  const visiblePages = useMemo(
    () => filterCmsBuilderPages(pages, pageQuery),
    [pageQuery, pages],
  );
  const visibleStorefrontPages = useMemo(
    () => filterCmsStorefrontPages(storefrontPages, pages, pageQuery),
    [pageQuery, pages, storefrontPages],
  );
  const pageSignature = useMemo(
    () => cmsPageListSignature(pages, storefrontPages),
    [pages, storefrontPages],
  );
  const availablePageCount = useMemo(
    () => cmsAvailablePageCount(pages, storefrontPages),
    [pages, storefrontPages],
  );

  useEffect(() => {
    if (!pageMenuOpen || !pageListRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const entries = pageListRef.current.querySelectorAll<HTMLElement>(
      "[data-cms-page-entry]",
    );
    if (!entries.length) return;

    const animation = animate(entries, {
      opacity: [0, 1],
      translateY: [8, 0],
      duration: 360,
      delay: stagger(18),
      ease: "out(3)",
    });

    return () => {
      animation.pause();
    };
  }, [pageMenuOpen, pageSignature]);

  useEffect(() => {
    setPageMenuOpen(false);
    setPageQuery("");
  }, [currentPageId]);

  return {
    pageListRef,
    pageMenuOpen,
    setPageMenuOpen,
    pageQuery,
    setPageQuery,
    visiblePages,
    visibleStorefrontPages,
    availablePageCount,
  };
}
