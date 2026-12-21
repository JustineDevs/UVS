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
import { CmsPageSettingsPanel } from "./CmsPageSettingsPanel";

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
      <CmsPageSettingsPanel
        editing={editing}
        setEditing={setEditing}
        canWrite={canWrite}
        previewUrl={previewUrl}
        blocksJson={blocksJson}
        setBlocksJson={setBlocksJson}
        showBlocksAdvancedJson={showBlocksAdvancedJson}
        setShowBlocksAdvancedJson={setShowBlocksAdvancedJson}
        jsonLdText={jsonLdText}
        setJsonLdText={setJsonLdText}
        slugWhenOpened={slugWhenOpened}
        redirectMessage={redirectMessage}
        saveError={saveError}
        onCreateSlugRedirect={() => void createSlugRedirect()}
        onRemove={() => void remove()}
        onClose={() => setEditing(null)}
      />
    );
    return (
      <>
        {newPageDialog}
      <CmsPageBuilder
        key={editing.id}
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
