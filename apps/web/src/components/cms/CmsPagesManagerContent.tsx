"use client";

import type { Dispatch, ReactNode, SetStateAction } from "react";
import type {
  CmsBlock,
  CmsMutationRecord,
} from "@universal-music-store/platform-data";
import {
  CmsEditingWorkspace,
  CmsHomeWorkspace,
  CmsPageListWorkspace,
} from "./CmsPagesManagerViews";
import type { CmsBuilderPageOption } from "./CmsPagesManagerViews";
import type { CmsSecurePreview } from "./useCmsSecurePreview";
import type { CmsPageRow } from "./useCmsPageRows";
import type { StorefrontCmsPage } from "./storefront-cms-pages";

type CmsPagesManagerContentProps = {
  status: string;
  startInBuilder: boolean;
  onBuilderClose?: () => void;
  canWrite: boolean;
  loadingRows: boolean;
  editing: CmsPageRow | null;
  setEditing: Dispatch<SetStateAction<CmsPageRow | null>>;
  showStorefrontHome: boolean;
  newPageDialogOpen: boolean;
  builderPages: CmsBuilderPageOption[];
  builderPageOptions: CmsBuilderPageOption[];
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
  loadError: string | null;
  rows: CmsPageRow[];
  newPageDialog: ReactNode;
  onCloseHome: () => void;
  onNewPage: () => void;
  onMakeStorefrontEditable: (_page: { title: string; slug: string }) => void;
  onSelectHomePage: (_id: string) => void;
  onCreateSlugRedirect: () => void;
  onRemove: () => void;
  onCloseEditing: () => void;
  onSave: (_blocks: CmsBlock[]) => void;
  onPublish: (_blocks: CmsBlock[]) => void;
  onSelectEditingPage: (_id: string) => void;
  onDuplicatePage: (_id: string) => void;
  onPreviewPage: (_page: StorefrontCmsPage) => void;
  onDeletePage: (_id: string) => void;
  onBlocksChange: (_blocks: CmsBlock[]) => void;
  onMutation: (_mutation: CmsMutationRecord) => void;
  onOpenHomepage: () => void;
  onOpenPage: (_page: CmsPageRow) => void;
};

export function CmsPagesManagerContent({
  status,
  startInBuilder,
  onBuilderClose,
  canWrite,
  loadingRows,
  editing,
  setEditing,
  showStorefrontHome,
  newPageDialogOpen,
  builderPages,
  builderPageOptions,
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
  loadError,
  rows,
  newPageDialog,
  onCloseHome,
  onNewPage,
  onMakeStorefrontEditable,
  onSelectHomePage,
  onCreateSlugRedirect,
  onRemove,
  onCloseEditing,
  onSave,
  onPublish,
  onSelectEditingPage,
  onDuplicatePage,
  onPreviewPage,
  onDeletePage,
  onBlocksChange,
  onMutation,
  onOpenHomepage,
  onOpenPage,
}: CmsPagesManagerContentProps) {
  if (status === "loading") {
    return <p className="text-sm text-slate-600">Loading session...</p>;
  }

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
    return (
      <CmsHomeWorkspace
        startInBuilder={startInBuilder}
        onBuilderClose={onBuilderClose}
        onClose={onCloseHome}
        onNewPage={onNewPage}
        onMakeStorefrontEditable={onMakeStorefrontEditable}
        pages={builderPages}
        onSelectPage={onSelectHomePage}
        newPageDialog={newPageDialog}
      />
    );
  }

  if (editing) {
    return (
      <CmsEditingWorkspace
        editing={editing}
        setEditing={setEditing}
        canWrite={canWrite}
        securePreview={securePreview}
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
        onClose={onCloseEditing}
        onSave={onSave}
        onPublish={onPublish}
        onSelectPage={onSelectEditingPage}
        onNewPage={onNewPage}
        onDuplicatePage={onDuplicatePage}
        onPreviewPage={onPreviewPage}
        onMakeStorefrontEditable={onMakeStorefrontEditable}
        onDeletePage={onDeletePage}
        pages={builderPageOptions}
        newPageDialog={newPageDialog}
        onChange={onBlocksChange}
        onMutation={onMutation}
      />
    );
  }

  return (
    <CmsPageListWorkspace
      rows={rows}
      loadingRows={loadingRows}
      loadError={loadError}
      onNewPage={onNewPage}
      onOpenHomepage={onOpenHomepage}
      onOpenPage={onOpenPage}
      newPageDialog={newPageDialog}
    />
  );
}
