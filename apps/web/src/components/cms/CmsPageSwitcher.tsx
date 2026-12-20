"use client";

import Image from "next/image";
import {
  Copy,
  Eye,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  X,
  ChevronDown,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  STOREFRONT_CMS_PAGES,
  type StorefrontCmsPage,
} from "./storefront-cms-pages";
import {
  useCmsPageNavigation,
  type BuilderPage,
} from "./useCmsPageNavigation";

type StorefrontPage = StorefrontCmsPage;

export type CmsPageSwitcherProps = {
  pages: BuilderPage[];
  currentPageId?: string;
  pageTitle?: string;
  settings?: ReactNode;
  onSelectPage?: (_id: string) => void;
  onNewPage?: () => void;
  onDuplicatePage?: (_id: string) => void;
  onPreviewPage?: (_page: StorefrontPage) => void;
  onMakeStorefrontEditable?: (_page: StorefrontPage) => void;
  onDeletePage?: (_id: string) => void;
  onOpenSettings: () => void;
  onOpenSections: () => void;
};

function PageListIcon() {
  return (
    <Image
      src="/editor-icons/icon-list.svg"
      alt=""
      aria-hidden="true"
      className="size-3.5"
      width={16}
      height={16}
    />
  );
}

export function CmsPageSwitcher({
  pages,
  currentPageId,
  pageTitle,
  settings,
  onSelectPage,
  onNewPage,
  onDuplicatePage,
  onPreviewPage,
  onMakeStorefrontEditable,
  onDeletePage,
  onOpenSettings,
  onOpenSections,
}: CmsPageSwitcherProps) {
  const {
    pageListRef,
    pageMenuOpen,
    setPageMenuOpen,
    pageQuery,
    setPageQuery,
    visiblePages,
    visibleStorefrontPages,
    availablePageCount,
  } = useCmsPageNavigation({
    pages,
    storefrontPages: STOREFRONT_CMS_PAGES,
  });

  return (
    <div className="relative ml-2 hidden min-w-0 sm:block">
      <button
        type="button"
        className="inline-flex max-w-56 items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        onClick={() => setPageMenuOpen((open) => !open)}
        aria-expanded={pageMenuOpen}
        aria-haspopup="listbox"
        aria-label="Choose page"
        title="Choose page"
      >
        <span className="grid size-6 place-items-center rounded bg-slate-100">
          <PageListIcon />
        </span>
        <span className="truncate">{pageTitle || "Page editor"}</span>
        <ChevronDown className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      </button>
      {pageMenuOpen ? (
        <div
          className="absolute left-0 top-full z-50 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
          role="dialog"
          aria-label="Page switcher"
        >
          <div className="flex items-center justify-between px-1 pb-2">
            <div>
              <p className="text-xs font-semibold text-slate-900">Pages</p>
              <p className="mt-0.5 text-[10px] text-slate-500">Choose a page to edit</p>
            </div>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-500">
              {availablePageCount}
            </span>
          </div>
          <label className="relative block">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={pageQuery}
              onChange={(event) => setPageQuery(event.target.value)}
              placeholder="Find a page"
              aria-label="Find a page"
              autoFocus
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-xs text-slate-700 outline-none transition-[border-color,box-shadow] placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900/10"
            />
            {pageQuery ? (
              <button
                type="button"
                onClick={() => setPageQuery("")}
                className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                aria-label="Clear page search"
                title="Clear search"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </label>
          <div className="mt-2 grid grid-cols-3 gap-1 border-b border-slate-100 pb-2">
            {onNewPage ? (
              <button
                type="button"
                onClick={() => {
                  onNewPage();
                  setPageMenuOpen(false);
                }}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md bg-slate-900 px-2 text-[10px] font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1"
                aria-label="Create a new page"
                title="Create a new page"
              >
                <Plus className="size-3" aria-hidden="true" />
                New page
              </button>
            ) : null}
            {settings ? (
              <button
                type="button"
                onClick={() => {
                  onOpenSettings();
                  setPageMenuOpen(false);
                }}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-md px-2 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1"
                aria-label="Page settings"
                title="Page settings"
              >
                <Settings2 className="size-3" aria-hidden="true" />
                Settings
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                onOpenSections();
                setPageMenuOpen(false);
              }}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-md px-2 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1"
              aria-label="Add a section"
              title="Add a section"
            >
              <Plus className="size-3" aria-hidden="true" />
              Section
            </button>
          </div>
          <div ref={pageListRef} className="max-h-80 overflow-y-auto pt-1" role="listbox" aria-label="Pages">
            {visiblePages.length ? (
              <>
                <p className="px-2.5 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Editable pages
                </p>
                {visiblePages.map((page) => (
                  <div
                    key={page.id}
                    data-cms-page-entry
                    data-cms-page-id={page.id}
                    role="option"
                    aria-selected={page.id === currentPageId}
                    className={`group flex items-center gap-1 rounded-lg px-1.5 py-1 ${page.id === currentPageId ? "bg-slate-100" : "hover:bg-slate-50"}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPage?.(page.id);
                        setPageMenuOpen(false);
                      }}
                      className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1.5 text-left text-xs ${page.id === currentPageId ? "font-semibold text-slate-900" : "text-slate-600"}`}
                    >
                      <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 truncate">{page.title || page.slug}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {onPreviewPage ? (
                        <button type="button" onClick={() => onPreviewPage(page)} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-white hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900" aria-label={`Preview ${page.title || page.slug}`} title="Preview page">
                          <Eye className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                      {onDuplicatePage && page.slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase() !== "home" ? (
                        <button type="button" onClick={() => onDuplicatePage(page.id)} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-white hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900" aria-label={`Duplicate ${page.title || page.slug}`} title="Duplicate page">
                          <Copy className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                      {onDeletePage && page.slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase() !== "home" ? (
                        <button type="button" onClick={() => onDeletePage(page.id)} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600" aria-label={`Delete ${page.title || page.slug}`} title="Delete page">
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </>
            ) : null}
            {visibleStorefrontPages.length ? (
              <>
                <p className="px-2.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Storefront pages</p>
                {visibleStorefrontPages.map((page) => (
                  <div key={page.id} data-cms-page-entry data-cms-page-id={page.id} className="group flex items-center gap-1 rounded-lg px-1.5 py-1 hover:bg-slate-50">
                    {onMakeStorefrontEditable ? (
                      <button type="button" onClick={() => onMakeStorefrontEditable(page)} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1.5 text-left text-xs text-slate-600 hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900" aria-label={`Edit ${page.title}`} title={`Edit ${page.title}`}>
                        <ExternalLink className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="min-w-0 truncate">{page.title}</span>
                      </button>
                    ) : (
                      <div className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-xs text-slate-600">
                        <ExternalLink className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="min-w-0 truncate">{page.title}</span>
                      </div>
                    )}
                    {onMakeStorefrontEditable ? (
                      <button type="button" onClick={() => onMakeStorefrontEditable(page)} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-white hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900" aria-label={`Make ${page.title} editable`} title="Open in editor">
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                    {onPreviewPage ? (
                      <button type="button" onClick={() => onPreviewPage(page)} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-white hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900" aria-label={`Open ${page.title}`} title="Open storefront page">
                        <Eye className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </>
            ) : null}
            {!visiblePages.length && !visibleStorefrontPages.length ? (
              <p className="px-2.5 py-3 text-xs text-slate-500">No pages found.</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
