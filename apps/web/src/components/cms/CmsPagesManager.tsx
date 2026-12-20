"use client";

import dynamic from "next/dynamic";
import { useSession } from "@/lib/auth-client";
import { useSearchParams } from "next/navigation";
import {
  staffHasPermission,
  type CmsBlock,
  type CmsMutationRecord,
} from "@universal-music-store/platform-data";
import { sanitizeTrustedPublicUrl } from "@/lib/platform";
import { useEffect, useMemo, useRef, useState } from "react";
import { CmsNewPageDialog } from "./CmsNewPageDialog";
import { cmsPreviewOrigin, useCmsSecurePreview } from "./useCmsSecurePreview";
import { useCmsPageRows, type CmsPageRow } from "./useCmsPageRows";
import { useCmsPageActions } from "./useCmsPageActions";

const CmsPageBuilder = dynamic(
  () => import("./CmsPageBuilder").then((module) => module.CmsPageBuilder),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Loading page editor…
      </div>
    ),
  },
);

const StorefrontPublicMetadataEditor = dynamic(
  () => import("@/components/StorefrontPublicMetadataEditor").then((module) => module.StorefrontPublicMetadataEditor),
  { ssr: false },
);
const StorefrontHomeVisualEditor = dynamic(
  () => import("./StorefrontHomeVisualEditor").then((module) => module.StorefrontHomeVisualEditor),
  { ssr: false },
);

function sanitizePreviewToken(value: string): string {
  return value.replace(/[^A-Za-z0-9._~-]/g, "");
}

export function CmsPagesManager({
  startInBuilder = false,
  onBuilderClose,
}: {
  startInBuilder?: boolean;
  onBuilderClose?: () => void;
}) {
  const { data: session, status } = useSession();
  const section = useSearchParams()?.get("section");
  const canWrite =
    process.env.NEXT_PUBLIC_AUTH_DISABLED === "true" ||
    process.env.NODE_ENV === "development" ||
    session?.user?.role === "admin" ||
    staffHasPermission(session?.user?.permissions ?? [], "content:write");
  const {
    rows,
    setRows,
    loadingRows,
    loadError,
    setLoadError,
    load,
  } = useCmsPageRows();
  const [editing, setEditing] = useState<CmsPageRow | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const mutationsRef = useRef<CmsMutationRecord[]>([]);
  const [blocksJson, setBlocksJson] = useState("[]");
  const [showBlocksAdvancedJson, setShowBlocksAdvancedJson] = useState(false);
  const [jsonLdText, setJsonLdText] = useState("");
  const [slugWhenOpened, setSlugWhenOpened] = useState<string | null>(null);
  const [redirectMessage, setRedirectMessage] = useState<string | null>(null);
  const [showStorefrontHome, setShowStorefrontHome] = useState(
    () => section === "home",
  );
  const [newPageDialogOpen, setNewPageDialogOpen] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState("New page");
  const [newPageSlug, setNewPageSlug] = useState("new-page");
  const [newPageTemplate, setNewPageTemplate] = useState("");
  const latestBlocksRef = useRef<CmsBlock[] | null>(null);
  const saveRequestRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    setShowStorefrontHome(section === "home");
  }, [section]);
  useEffect(() => {
    if (!editing) return;
    setBlocksJson(JSON.stringify(editing.blocks ?? [], null, 2));
    setShowBlocksAdvancedJson(false);
    setJsonLdText(
      editing.json_ld == null ? "" : JSON.stringify(editing.json_ld, null, 2),
    );
  }, [editing]);

  const previewPageId = editing?.id ?? null;
  const previewSlug = editing?.slug ?? "";
  const previewLocale = editing?.locale ?? "en";
  const previewToken = editing?.preview_token ?? null;

  const securePreview = useCmsSecurePreview({
    pageId: previewPageId,
    slug: previewSlug,
    locale: previewLocale,
    previewToken,
    onError: setLoadError,
  });

  const {
    openPage,
    openNewPage,
    createNewPageDraft,
    save,
    remove,
    deletePage,
    duplicatePage,
    makeStorefrontPageEditable,
    previewPage,
    createSlugRedirect,
  } = useCmsPageActions({
    rows,
    setRows,
    editing,
    setEditing,
    canWrite,
    startInBuilder,
    showBlocksAdvancedJson,
    blocksJson,
    jsonLdText,
    newPageTitle,
    newPageSlug,
    newPageTemplate,
    setNewPageDialogOpen,
    setShowStorefrontHome,
    setSaveError,
    setSlugWhenOpened,
    setRedirectMessage,
    setNewPageTitle,
    setNewPageSlug,
    setNewPageTemplate,
    load,
    mutationsRef,
    latestBlocksRef,
    saveRequestRef,
    slugWhenOpened,
  });

  useEffect(() => {
    if (!startInBuilder || editing || loadingRows || showStorefrontHome || newPageDialogOpen) return;
    const homepage = rows.find((page) => {
      const slug = page.slug.trim().toLowerCase();
      return slug === "home" || slug === "/";
    });
    if (homepage) openPage(homepage);
    else setShowStorefrontHome(true);
  }, [editing, loadingRows, newPageDialogOpen, rows, showStorefrontHome, startInBuilder]);

  const newPageDialog = (
    <CmsNewPageDialog
      open={newPageDialogOpen}
      title={newPageTitle}
      slug={newPageSlug}
      templateId={newPageTemplate}
      templates={rows}
      onTitleChange={setNewPageTitle}
      onSlugChange={setNewPageSlug}
      onTemplateChange={setNewPageTemplate}
      onClose={() => setNewPageDialogOpen(false)}
      onCreate={() => void createNewPageDraft()}
    />
  );

  // Home is backed by the native homepage editor rather than a CMS page row,
  // but it still belongs in the same page switcher as every editable page.
  const builderPages = useMemo(
    () => [
      { id: "home", title: "Home page", slug: "/", status: "published" },
      ...rows.filter((page) => {
        const slug = page.slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
        return slug !== "home";
      }),
    ],
    [rows],
  );
  const builderPageOptions = useMemo(
    () => builderPages.map(({ id, title, slug, status }) => ({ id, title, slug, status })),
    [builderPages],
  );

  if (status === "loading")
    return <p className="text-sm text-slate-600">Loading session...</p>;

  // The dedicated Build route must never flash the legacy page-list workspace
  // while its initial page selection is being resolved. Keep the route in its
  // immersive shell until the homepage/page editor is ready.
  if (
    startInBuilder &&
    (loadingRows || (!editing && !showStorefrontHome && !newPageDialogOpen))
  ) {
    return (
      <div className="flex min-h-full min-w-full items-center justify-center bg-slate-100 text-sm text-slate-500">
        Loading visual builder…
      </div>
    );
  }

  if (showStorefrontHome) {
    const homeEditor = (
      <StorefrontHomeVisualEditor
        onClose={() => {
          if (startInBuilder && onBuilderClose) onBuilderClose();
          else setShowStorefrontHome(false);
        }}
        onNewPage={openNewPage}
        onMakeStorefrontEditable={(page: { title: string; slug: string }) => void makeStorefrontPageEditable(page)}
        pages={builderPages}
        onSelectPage={(id: string) => {
          if (id === "home") return;
          const page = rows.find((item) => item.id === id);
          if (page) {
            setShowStorefrontHome(false);
            openPage(page);
          }
        }}
      />
    );
    if (startInBuilder) {
      return (
        <>
          {homeEditor}
          {newPageDialog}
        </>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Homepage
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              The public homepage is managed here as the first page in the
              same Build workspace as every other page.
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => setShowStorefrontHome(false)}
          >
            Back to page list
          </button>
        </div>
        <StorefrontPublicMetadataEditor />
        {homeEditor}
        {newPageDialog}
      </div>
    );
  }

  if (editing) {
    const isHomepage = editing.slug.trim().toLowerCase() === "home" || editing.slug.trim() === "/";
    const previewUrl = securePreview
      ? sanitizeTrustedPublicUrl(securePreview.url, [cmsPreviewOrigin()]) ?? ""
      : "";
    const settings = (
      <div className="space-y-4 text-xs">
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Page identity
          </p>
          <label className="block text-slate-500">
            Slug
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.slug}
              onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
            />
          </label>
          <label className="mt-3 block text-slate-500">
            Title
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.title}
              onChange={(e) =>
                setEditing({ ...editing, title: e.target.value })
              }
            />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block text-slate-500">
              Locale
              <select
                className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
                value={editing.locale}
                onChange={(e) =>
                  setEditing({ ...editing, locale: e.target.value })
                }
              >
                <option value="en">en</option>
                <option value="fil">fil</option>
              </select>
            </label>
            <label className="block text-slate-500">
              Type
              <select
                className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
                value={editing.page_type}
                onChange={(e) =>
                  setEditing({ ...editing, page_type: e.target.value })
                }
              >
                <option value="static">static</option>
                <option value="landing">landing</option>
                <option value="legal">legal</option>
              </select>
            </label>
          </div>
        </div>
        <label className="block text-slate-500">
          Body HTML
          <textarea
            className="mt-1 min-h-28 w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700"
            value={editing.body}
            onChange={(e) => setEditing({ ...editing, body: e.target.value })}
          />
        </label>
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Navigation
          </p>
          <label className="block text-slate-500">
            Parent slug
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.parent_slug ?? ""}
              onChange={(e) =>
                setEditing({ ...editing, parent_slug: e.target.value || null })
              }
            />
          </label>
          <label className="mt-3 block text-slate-500">
            Breadcrumb label
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.breadcrumb_label ?? ""}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  breadcrumb_label: e.target.value || null,
                })
              }
            />
          </label>
        </div>
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Publishing
          </p>
          <label className="block text-slate-500">
            Status
            <select
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.status}
              onChange={(e) =>
                setEditing({ ...editing, status: e.target.value })
              }
            >
              <option value="draft">draft</option>
              <option value="published">published</option>
              <option value="scheduled">scheduled</option>
            </select>
          </label>
          <label className="mt-3 block text-slate-500">
            Preview token
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-700"
              value={editing.preview_token ?? ""}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  preview_token: sanitizePreviewToken(e.target.value) || null,
                })
              }
            />
          </label>
          <label className="mt-3 block text-slate-500">
            Scheduled publish date
            <input
              type="datetime-local"
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.scheduled_publish_at ? editing.scheduled_publish_at.slice(0, 16) : ""}
              disabled={editing.status !== "scheduled"}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  scheduled_publish_at: e.target.value
                    ? new Date(e.target.value).toISOString()
                    : null,
                })
              }
            />
            <span className="mt-1 block text-[10px] text-slate-400">
              Required when status is scheduled.
            </span>
          </label>
          <a
            className="mt-3 inline-flex text-xs text-primary underline"
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open storefront preview
          </a>
        </div>
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            SEO
          </p>
          <label className="block text-slate-500">
            Meta title
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.meta_title ?? ""}
              onChange={(e) =>
                setEditing({ ...editing, meta_title: e.target.value || null })
              }
            />
          </label>
          <label className="mt-3 block text-slate-500">
            Meta description
            <textarea
              className="mt-1 min-h-20 w-full rounded border border-slate-200 bg-white p-2 text-xs text-slate-700"
              value={editing.meta_description ?? ""}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  meta_description: e.target.value || null,
                })
              }
            />
          </label>
          <label className="mt-3 block text-slate-500">
            Canonical URL
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.canonical_url ?? ""}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  canonical_url: e.target.value || null,
                })
              }
            />
          </label>
          <label className="mt-3 block text-slate-500">
            OG image URL
            <input
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.og_image_url ?? ""}
              onChange={(e) =>
                setEditing({ ...editing, og_image_url: e.target.value || null })
              }
            />
          </label>
          <label className="mt-3 block text-slate-500">
            JSON-LD
            <textarea
              className="mt-1 min-h-20 w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700"
              value={jsonLdText}
              onChange={(e) => setJsonLdText(e.target.value)}
            />
          </label>
        </div>
        <div>
          <button
            type="button"
            className="text-[11px] text-slate-500 underline"
            onClick={() => setShowBlocksAdvancedJson((value) => !value)}
          >
            {showBlocksAdvancedJson ? "Hide" : "Show"} advanced blocks JSON
          </button>
          {showBlocksAdvancedJson ? (
            <textarea
              aria-label="Advanced blocks JSON"
              className="mt-2 min-h-40 w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700"
              value={blocksJson}
              onChange={(e) => setBlocksJson(e.target.value)}
            />
          ) : null}
        </div>
        {slugWhenOpened && slugWhenOpened !== editing.slug ? (
          <div className="rounded border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
            <p>Slug changed from {slugWhenOpened}</p>
            <button
              type="button"
              className="mt-2 underline"
              onClick={() => void createSlugRedirect()}
            >
              Create 301 redirect
            </button>
            {redirectMessage ? (
              <p className="mt-2 text-slate-600">{redirectMessage}</p>
            ) : null}
          </div>
        ) : null}
        {saveError ? (
          <p
            className="rounded border border-red-200 bg-red-50 p-3 text-[11px] text-red-700"
            role="alert"
          >
            {saveError}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            className="h-8 rounded bg-red-50 px-3 text-xs text-red-700 hover:bg-red-100"
            disabled={!canWrite || !editing.id}
            onClick={() => void remove()}
          >
            Delete page
          </button>
          <button
            type="button"
            className="h-8 rounded border border-slate-200 px-3 text-xs text-slate-600 hover:bg-slate-50"
            onClick={() => setEditing(null)}
          >
            Close editor
          </button>
        </div>
      </div>
    );
    return (
      <>
        {newPageDialog}
      <CmsPageBuilder
        value={editing.blocks ?? []}
        disabled={!canWrite}
        immersive
        pageTitle={editing.title}
        pageBody={editing.body}
        onPageBodyChange={(body: string) => setEditing({ ...editing, body })}
        onSave={(currentBlocks: CmsBlock[]) => void save(currentBlocks)}
        onPublish={(currentBlocks: CmsBlock[]) => void save(currentBlocks, "published")}
        previewUrl={previewUrl}
        previewBootstrapToken={securePreview?.bootstrap}
        previewMode={isHomepage ? "home" : "page"}
        pages={builderPageOptions}
        currentPageId={editing.id}
        onSelectPage={(id: string) => {
          if (id === "home") {
            setEditing(null);
            setShowStorefrontHome(true);
            return;
          }
          const page = rows.find((item) => item.id === id);
          if (page) openPage(page);
        }}
        onNewPage={openNewPage}
        onDuplicatePage={(id: string) => void duplicatePage(id)}
        onPreviewPage={(page: { id: string; title: string; slug: string; status: string }) => void previewPage(page)}
        onMakeStorefrontEditable={(page: { title: string; slug: string }) => void makeStorefrontPageEditable(page)}
        onDeletePage={(id: string) => void deletePage(id)}
        settings={settings}
        onClose={() => {
          if (onBuilderClose) onBuilderClose();
          else setEditing(null);
        }}
        onChange={(next: CmsBlock[]) =>
          (latestBlocksRef.current = next, setEditing((current) => current ? { ...current, blocks: next } : current))
        }
        onMutation={(mutation: CmsMutationRecord) => {
          mutationsRef.current = [...mutationsRef.current, mutation];
        }}
      />
      </>
    );
  }

  return (
    <>
    {newPageDialog}
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Pages</h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose a page to open the visual editor.
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          onClick={openNewPage}
        >
          New page
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/15 bg-primary/[0.04] px-4 py-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            Homepage
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Homepage sections, navigation-aware preview, SEO metadata, and
            publish settings live in this unified Build workspace.
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-primary/20 bg-white px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5"
          onClick={() => setShowStorefrontHome(true)}
        >
          Edit homepage
        </button>
      </div>
      {loadError ? <p className="text-sm text-red-700">{loadError}</p> : null}
      {loadingRows ? (
        <p className="text-sm text-slate-600">Loading pages...</p>
      ) : null}
      {!loadingRows && !rows.length ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No pages exist yet. Create a page to open the Build workspace.
        </div>
      ) : null}
      {rows.length ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="grid grid-cols-[minmax(0,1fr)_8rem_7rem] border-b border-slate-200 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Page</span>
            <span>Status</span>
            <span className="text-right">Action</span>
          </div>
          {rows.map((page) => (
            <div
              key={page.id}
              className="grid grid-cols-[minmax(0,1fr)_8rem_7rem] items-center border-b border-slate-100 px-4 py-4 last:border-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {page.title || page.slug}
                </p>
                <p className="mt-1 truncate font-mono text-xs text-slate-500">
                  /p/{page.slug}
                </p>
              </div>
              <span className="text-xs text-slate-500">{page.status}</span>
              <button
                type="button"
                className="justify-self-end text-xs font-semibold text-primary underline"
                onClick={() => openPage(page)}
              >
                Open editor
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
    </>
  );
}
