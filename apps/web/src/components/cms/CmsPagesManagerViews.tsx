"use client";

import dynamic from "next/dynamic";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import type {
  CmsBlock,
  CmsMutationRecord,
} from "@universal-music-store/platform-data";
import { sanitizeTrustedPublicUrl } from "@/lib/platform";
import { CmsPageSettingsPanel } from "./CmsPageSettingsPanel";
import { cmsPreviewOrigin, type CmsSecurePreview } from "./useCmsSecurePreview";
import type { CmsPageRow } from "./useCmsPageRows";

const CmsPageBuilder = dynamic(
  () => import("./CmsPageBuilder").then((module) => module.CmsPageBuilder),
  { ssr: false },
);

const StorefrontPublicMetadataEditor = dynamic(
  () =>
    import("@/components/StorefrontPublicMetadataEditor").then(
      (module) => module.StorefrontPublicMetadataEditor,
    ),
  { ssr: false },
);

const StorefrontHomeVisualEditor = dynamic(
  () =>
    import("./StorefrontHomeVisualEditor").then(
      (module) => module.StorefrontHomeVisualEditor,
    ),
  { ssr: false },
);

export type CmsBuilderPageOption = {
  id: string;
  title: string;
  slug: string;
  status: string;
};

type CmsStorefrontPage = {
  title: string;
  slug: string;
};

export function CmsHomeWorkspace({
  startInBuilder,
  onBuilderClose,
  onClose,
  onNewPage,
  onMakeStorefrontEditable,
  pages,
  onSelectPage,
  newPageDialog,
}: {
  startInBuilder: boolean;
  onBuilderClose?: () => void;
  onClose: () => void;
  onNewPage: () => void;
  onMakeStorefrontEditable: (..._: [CmsStorefrontPage]) => void;
  pages: CmsBuilderPageOption[];
  onSelectPage: (..._: [string]) => void;
  newPageDialog: ReactNode;
}) {
  const homeEditor = (
    <StorefrontHomeVisualEditor
      onClose={() => {
        if (startInBuilder && onBuilderClose) onBuilderClose();
        else onClose();
      }}
      onNewPage={onNewPage}
      onMakeStorefrontEditable={onMakeStorefrontEditable}
      pages={pages}
      onSelectPage={onSelectPage}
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
          <h2 className="text-lg font-semibold text-slate-900">Homepage</h2>
          <p className="mt-1 text-sm text-slate-500">
            The public homepage is managed here as the first page in the same
            Build workspace as every other page.
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          onClick={onClose}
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

export function CmsEditingWorkspace({
  editing,
  setEditing,
  canWrite,
  securePreview,
  blocksJson,
  setBlocksJson,
  showBlocksAdvancedJson,
  setShowBlocksAdvancedJson,
  jsonLdText,
  setJsonLdText,
  slugWhenOpened,
  redirectMessage,
  saveError,
  onCreateSlugRedirect,
  onRemove,
  onClose,
  onSave,
  onPublish,
  onSelectPage,
  onNewPage,
  onDuplicatePage,
  onPreviewPage,
  onMakeStorefrontEditable,
  onDeletePage,
  pages,
  onChange,
  onMutation,
  newPageDialog,
}: {
  editing: CmsPageRow;
  setEditing: Dispatch<SetStateAction<CmsPageRow | null>>;
  canWrite: boolean;
  securePreview: CmsSecurePreview | null;
  blocksJson: string;
  setBlocksJson: Dispatch<SetStateAction<string>>;
  showBlocksAdvancedJson: boolean;
  setShowBlocksAdvancedJson: Dispatch<SetStateAction<boolean>>;
  jsonLdText: string;
  setJsonLdText: Dispatch<SetStateAction<string>>;
  slugWhenOpened: string | null;
  redirectMessage: string | null;
  saveError: string | null;
  onCreateSlugRedirect: () => void;
  onRemove: () => void;
  onClose: () => void;
  onSave: (..._: [CmsBlock[]]) => void;
  onPublish: (..._: [CmsBlock[]]) => void;
  onSelectPage: (..._: [string]) => void;
  onNewPage: () => void;
  onDuplicatePage: (..._: [string]) => void;
  onPreviewPage: (..._: [CmsBuilderPageOption]) => void;
  onMakeStorefrontEditable: (..._: [CmsStorefrontPage]) => void;
  onDeletePage: (..._: [string]) => void;
  pages: CmsBuilderPageOption[];
  onChange: (..._: [CmsBlock[]]) => void;
  onMutation: (..._: [CmsMutationRecord]) => void;
  newPageDialog: ReactNode;
}) {
  const isHomepage =
    editing.slug.trim().toLowerCase() === "home" || editing.slug.trim() === "/";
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
      onCreateSlugRedirect={onCreateSlugRedirect}
      onRemove={onRemove}
      onClose={onClose}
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
        onSave={onSave}
        onPublish={onPublish}
        previewUrl={previewUrl}
        previewBootstrapToken={securePreview?.bootstrap}
        previewMode={isHomepage ? "home" : "page"}
        pages={pages}
        currentPageId={editing.id}
        onSelectPage={onSelectPage}
        onNewPage={onNewPage}
        onDuplicatePage={onDuplicatePage}
        onPreviewPage={onPreviewPage}
        onMakeStorefrontEditable={onMakeStorefrontEditable}
        onDeletePage={onDeletePage}
        settings={settings}
        onClose={onClose}
        onChange={onChange}
        onMutation={onMutation}
      />
    </>
  );
}

export function CmsPageListWorkspace({
  rows,
  loadingRows,
  loadError,
  onNewPage,
  onOpenHomepage,
  onOpenPage,
  newPageDialog,
}: {
  rows: CmsPageRow[];
  loadingRows: boolean;
  loadError: string | null;
  onNewPage: () => void;
  onOpenHomepage: () => void;
  onOpenPage: (..._: [CmsPageRow]) => void;
  newPageDialog: ReactNode;
}) {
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
            onClick={onNewPage}
          >
            New page
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/15 bg-primary/[0.04] px-4 py-4">
          <div>
            <p className="text-sm font-semibold text-slate-900">Homepage</p>
            <p className="mt-1 text-xs text-slate-500">
              Homepage sections, navigation-aware preview, SEO metadata, and
              publish settings live in this unified Build workspace.
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg border border-primary/20 bg-white px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5"
            onClick={onOpenHomepage}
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
                  onClick={() => onOpenPage(page)}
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
