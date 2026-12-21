"use client";

import type { CmsBlock } from "@universal-music-store/platform-data";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import {
  redoCmsCommand,
  undoCmsCommand,
  type CmsHistory,
} from "@/lib/cms-tree-commands";
import type { StyleTheme } from "@/lib/visual-editor/style-manager";
import type { StorefrontCmsPage } from "./storefront-cms-pages";
import type { BuilderPage } from "./useCmsPageNavigation";
import type { CmsRevisionRow } from "./useCmsRevisions";
import { CmsBuilderHistoryControls } from "./CmsBuilderHistoryControls";
import { CmsBuilderLayoutDialog } from "./CmsBuilderLayoutDialog";
import { CmsBuilderViewportControls } from "./CmsBuilderViewportControls";
import { CmsPageSwitcher } from "./CmsPageSwitcher";
import { CmsRevisionMenu } from "./CmsRevisionMenu";
import type { CmsInspectorTab } from "./CmsInspectorTabs";
import {
  persistedCmsMutation,
  type CmsMutationShape,
} from "./cms-page-builder-model";
import { type CanvasDevice } from "./cms-page-builder-palette";

export function CmsBuilderToolbar({
  disabled,
  history,
  blocks,
  currentPageId,
  revisions,
  revisionsLoading,
  revisionsOpen,
  onToggleRevisions,
  onRestoreRevision,
  onChange,
  onHistoryChange,
  onMutation,
  onClose,
  leftOpen,
  rightOpen,
  navigatorActive,
  navigatorVisible,
  filesActive,
  layoutDialogOpen,
  onToggleLeft,
  onOpenFiles,
  onToggleLayout,
  onApplyLayout,
  onToggleNavigator,
  onOpenNavigator,
  pages,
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
  device,
  onDeviceChange,
  breakpointsOpen,
  onToggleBreakpoints,
  zoom,
  onZoomChange,
  onToggleFullscreen,
  styleTheme,
  onToggleTheme,
  toolbarActions,
  onSave,
  previewUrl,
  onPublish,
  rightTab,
  onToggleCode,
}: {
  disabled: boolean;
  history: CmsHistory;
  blocks: CmsBlock[];
  currentPageId?: string;
  revisions: CmsRevisionRow[];
  revisionsLoading: boolean;
  revisionsOpen: boolean;
  onToggleRevisions: () => void;
  onRestoreRevision: (_revision: number) => void;
  onChange: (_blocks: CmsBlock[]) => void;
  onHistoryChange: (_history: CmsHistory) => void;
  onMutation?: (_mutation: CmsMutationShape) => void;
  onClose?: () => void;
  leftOpen: boolean;
  rightOpen: boolean;
  navigatorActive: boolean;
  navigatorVisible: boolean;
  filesActive: boolean;
  layoutDialogOpen: boolean;
  onToggleLeft: () => void;
  onOpenFiles: () => void;
  onToggleLayout: () => void;
  onApplyLayout: (_showLeft: boolean, _showRight: boolean) => void;
  onToggleNavigator: () => void;
  onOpenNavigator: () => void;
  pages: BuilderPage[];
  pageTitle?: string;
  settings?: ReactNode;
  onSelectPage?: (_id: string) => void;
  onNewPage?: () => void;
  onDuplicatePage?: (_id: string) => void;
  onPreviewPage?: (_page: StorefrontCmsPage) => void;
  onMakeStorefrontEditable?: (_page: StorefrontCmsPage) => void;
  onDeletePage?: (_id: string) => void;
  onOpenSettings: () => void;
  onOpenSections: () => void;
  device: CanvasDevice;
  onDeviceChange: (_device: CanvasDevice) => void;
  breakpointsOpen: boolean;
  onToggleBreakpoints: () => void;
  zoom: number;
  onZoomChange: (_zoom: number) => void;
  onToggleFullscreen: () => void;
  styleTheme: StyleTheme;
  onToggleTheme: () => void;
  toolbarActions?: ReactNode;
  onSave?: () => void;
  previewUrl: string;
  onPublish?: () => void;
  rightTab: CmsInspectorTab;
  onToggleCode: () => void;
}) {
  return (
    <header
      className="relative z-50 flex min-h-14 shrink-0 flex-wrap items-center gap-1 overflow-y-auto border-b border-slate-200/90 bg-white/95 pl-12 pr-3 text-slate-500 backdrop-blur max-sm:max-h-24"
      role="toolbar"
      aria-label="CMS editor actions"
      aria-controls="cms-editor-canvas"
    >
      <button
        type="button"
        className="absolute left-2 grid size-9 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        onClick={onClose}
        aria-label="Back to admin"
        title="Back to admin"
      >
        <ArrowLeft className="size-4 text-slate-600" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="grid size-9 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        onClick={onOpenFiles}
        aria-label="Toggle file manager"
        aria-pressed={filesActive}
        title="Toggle file manager"
      >
        <VisualEditorIcon name="file-manager-layout" />
      </button>
      <button
        type="button"
        className="grid size-9 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
        onClick={onToggleLeft}
        aria-label="Toggle left column"
        aria-pressed={leftOpen}
        title="Toggle left column"
      >
        <VisualEditorIcon name="left-column-layout" />
      </button>
      <div className="relative">
        <button
          type="button"
          className={`grid size-9 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 ${layoutDialogOpen ? "bg-slate-100 text-slate-900" : ""}`}
          onClick={onToggleLayout}
          aria-expanded={layoutDialogOpen}
          aria-haspopup="dialog"
          aria-label="Open layout options"
          title="Layout options"
        >
          <VisualEditorIcon name="right-column-layout" />
        </button>
        {layoutDialogOpen ? (
          <CmsBuilderLayoutDialog
            leftOpen={leftOpen}
            rightOpen={rightOpen}
            navigatorVisible={navigatorVisible}
            onApplyLayout={onApplyLayout}
            onToggleNavigator={onToggleNavigator}
          />
        ) : null}
      </div>
      <div className="mx-2 h-5 w-px bg-slate-200" aria-hidden="true" />
      <CmsBuilderHistoryControls
        disabled={disabled}
        canUndo={Boolean(history.past.length)}
        canRedo={Boolean(history.future.length)}
        onUndo={() => {
          const result = undoCmsCommand(history, blocks);
          if (result.state === blocks) return;
          onHistoryChange(result.history);
          onChange(result.state);
          const mutation = persistedCmsMutation(blocks, result.state);
          if (mutation) onMutation?.(mutation);
        }}
        onRedo={() => {
          const result = redoCmsCommand(history, blocks);
          if (result.state === blocks) return;
          onHistoryChange(result.history);
          onChange(result.state);
          const mutation = persistedCmsMutation(blocks, result.state);
          if (mutation) onMutation?.(mutation);
        }}
        navigatorActive={navigatorActive}
        onOpenNavigator={onOpenNavigator}
      />
      {currentPageId ? (
        <CmsRevisionMenu
          revisions={revisions}
          loading={revisionsLoading}
          open={revisionsOpen}
          onToggle={onToggleRevisions}
          onRestore={onRestoreRevision}
        />
      ) : null}
      <CmsPageSwitcher
        key={currentPageId ?? "home"}
        pages={pages}
        currentPageId={currentPageId}
        pageTitle={pageTitle}
        settings={settings}
        onSelectPage={onSelectPage}
        onNewPage={onNewPage}
        onDuplicatePage={onDuplicatePage}
        onPreviewPage={onPreviewPage}
        onMakeStorefrontEditable={onMakeStorefrontEditable}
        onDeletePage={onDeletePage}
        onOpenSettings={onOpenSettings}
        onOpenSections={onOpenSections}
      />
      <CmsBuilderViewportControls
        device={device}
        onDeviceChange={onDeviceChange}
        breakpointsOpen={breakpointsOpen}
        onToggleBreakpoints={onToggleBreakpoints}
        zoom={zoom}
        onZoomChange={onZoomChange}
        onToggleFullscreen={onToggleFullscreen}
        styleTheme={styleTheme}
        onToggleTheme={onToggleTheme}
        toolbarActions={toolbarActions}
        onSave={onSave}
        previewUrl={previewUrl}
        onPublish={onPublish}
        disabled={disabled}
        codeOpen={rightOpen && rightTab === "code"}
        onToggleCode={onToggleCode}
      />
    </header>
  );
}

function VisualEditorIcon({
  name,
}: {
  name: "file-manager-layout" | "left-column-layout" | "right-column-layout";
}) {
  return (
    <Image
      src={`/editor-icons/${name}.svg`}
      alt=""
      aria-hidden="true"
      width={16}
      height={16}
      className="size-4"
    />
  );
}
