"use client";

import type {
  CmsComponentDefinition,
  CmsPageBlockPresetRow,
} from "@universal-music-store/platform-data";
import { Minus, X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { ColorPalette } from "@/lib/visual-editor/color-palette";
import type { VisualComponentDefinition } from "@/lib/visual-editor/component-definitions";
import { CmsConfigurationPanel } from "./CmsConfigurationPanel";
import { CmsBuilderPalette } from "./CmsBuilderPalette";
import { ComponentTree, type ComponentNode } from "./CmsBuilderTree";

type CmsLeftTab =
  | "pages"
  | "components"
  | "sections"
  | "layers"
  | "files"
  | "configuration"
  | "ai";

type PaletteTab = "components" | "sections";
type SectionPaletteTab = "sections" | "page-sections";
type ConfigurationTab = "styles" | "variables";
type PaletteBlock = { type: string; label: string; group: string };

type Props = {
  leftPaneWidth: number;
  leftTab: CmsLeftTab;
  disabled: boolean;
  navigatorPanel: ReactNode;
  mediaManager: ReactNode;
  cssVariables: ColorPalette;
  configurationTab: ConfigurationTab;
  configurationQuery: string;
  stylesBaseOpen: boolean;
  paletteTab: PaletteTab;
  sectionPaletteTab: SectionPaletteTab;
  paletteQuery: string;
  paletteGroups: string[];
  groupedDefinitions: Record<string, CmsComponentDefinition[]>;
  groupedSourceDefinitions: Record<string, VisualComponentDefinition[]>;
  groupedBlocks: Record<string, PaletteBlock[]>;
  fixedComponentTypes: ReadonlySet<string>;
  collapsedPaletteGroups: Set<string>;
  componentTree: ComponentNode[];
  selectedComponentId: string | null;
  expandedNodeIds: Set<string>;
  presets: CmsPageBlockPresetRow[];
  presetId: string;
  presetName: string;
  onConfigurationTabChange: (_tab: ConfigurationTab) => void;
  onConfigurationQueryChange: (_query: string) => void;
  onToggleStylesBase: () => void;
  onPaletteTabChange: (_tab: PaletteTab) => void;
  onSectionPaletteTabChange: (_tab: SectionPaletteTab) => void;
  onPaletteQueryChange: (_query: string) => void;
  onTogglePaletteGroup: (_group: string) => void;
  onAddBlock: (_type: string) => void;
  onMessage: (_message: string) => void;
  onToggleExpandedNode: (_id: string) => void;
  onSelectNode: (_node: ComponentNode) => void;
  onPresetIdChange: (_id: string) => void;
  onPresetNameChange: (_name: string) => void;
  onAppendPreset: () => void;
  onSavePreset: () => void;
  onClose: () => void;
};

export function CmsBuilderSidebar({
  leftPaneWidth,
  leftTab,
  disabled,
  navigatorPanel,
  mediaManager,
  cssVariables,
  configurationTab,
  configurationQuery,
  stylesBaseOpen,
  paletteTab,
  sectionPaletteTab,
  paletteQuery,
  paletteGroups,
  groupedDefinitions,
  groupedSourceDefinitions,
  groupedBlocks,
  fixedComponentTypes,
  collapsedPaletteGroups,
  componentTree,
  selectedComponentId,
  expandedNodeIds,
  presets,
  presetId,
  presetName,
  onConfigurationTabChange,
  onConfigurationQueryChange,
  onToggleStylesBase,
  onPaletteTabChange,
  onSectionPaletteTabChange,
  onPaletteQueryChange,
  onTogglePaletteGroup,
  onAddBlock,
  onMessage,
  onToggleExpandedNode,
  onSelectNode,
  onPresetIdChange,
  onPresetNameChange,
  onAppendPreset,
  onSavePreset,
  onClose,
}: Props) {
  const paletteSearchLabel =
    leftTab === "sections"
      ? sectionPaletteTab === "page-sections"
        ? "Search page sections"
        : "Search sections"
      : paletteTab === "sections"
        ? "Search blocks"
        : "Search components";

  return (
    <aside
      className="z-30 flex min-h-0 w-[var(--cms-pane-width)] shrink-0 flex-col border-r border-slate-200 bg-slate-50/80 max-sm:absolute max-sm:left-11 max-sm:top-14 max-sm:bottom-0 max-sm:w-[min(290px,max(0px,calc(100vw_-_44px)))] max-sm:shadow-xl"
      style={{ "--cms-pane-width": `${leftPaneWidth}px` } as CSSProperties}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        {leftTab === "layers" ? navigatorPanel : null}
        {leftTab === "files" ? (
          <div className="-m-4 min-h-full">{mediaManager}</div>
        ) : null}
        {leftTab === "configuration" ? (
          <CmsConfigurationPanel
            cssVariables={cssVariables}
            tab={configurationTab}
            query={configurationQuery}
            stylesBaseOpen={stylesBaseOpen}
            onTabChange={onConfigurationTabChange}
            onQueryChange={onConfigurationQueryChange}
            onToggleStylesBase={onToggleStylesBase}
          />
        ) : null}
        {leftTab === "ai" ? (
          <section
            aria-label="AI assistant (temporarily unavailable)"
            className="space-y-3 opacity-75"
          >
            <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
              AI assistant is temporarily unavailable. This panel remains
              visible for the planned workflow.
            </p>
            <p className="rounded border border-slate-200 bg-slate-50 px-2.5 py-3 text-[11px] leading-4 text-slate-500">
              The assistant is not configured for this workspace yet. Use the
              Components and Blocks panels to edit the page.
            </p>
          </section>
        ) : null}
        {leftTab === "components" || leftTab === "sections" ? (
          <>
            <div
              role="tablist"
              aria-label={
                leftTab === "components"
                  ? "Component palette"
                  : "Section palette"
              }
              className="mb-3 flex items-center gap-1 border-b border-slate-200 pb-2"
            >
              {(leftTab === "components"
                ? ([
                    ["components", "Components"],
                    ["sections", "Blocks"],
                  ] as const)
                : ([
                    ["sections", "Sections"],
                    ["page-sections", "Page Sections"],
                  ] as const)
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() =>
                    leftTab === "components"
                      ? onPaletteTabChange(tab as PaletteTab)
                      : onSectionPaletteTabChange(tab as SectionPaletteTab)
                  }
                  role="tab"
                  aria-selected={
                    leftTab === "components"
                      ? paletteTab === tab
                      : sectionPaletteTab === tab
                  }
                  className={`rounded px-2 py-1 text-[11px] ${((leftTab === "components" ? paletteTab : sectionPaletteTab) === tab) ? "bg-slate-100 font-medium text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {leftTab !== "sections" || sectionPaletteTab === "sections" ? (
              <div className="mb-3 flex items-center gap-1">
                <button
                  type="button"
                  className="grid size-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                  aria-label={
                    leftTab === "sections"
                      ? "Collapse section palette"
                      : "Collapse component palette"
                  }
                  title={
                    leftTab === "sections"
                      ? "Collapse section palette"
                      : "Collapse component palette"
                  }
                  onClick={onClose}
                >
                  <Minus className="size-3" />
                </button>
                <input
                  type="search"
                  value={paletteQuery}
                  onChange={(event) => onPaletteQueryChange(event.target.value)}
                  placeholder={paletteSearchLabel}
                  aria-label={paletteSearchLabel}
                  className="h-8 min-w-0 flex-1 rounded border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 placeholder:text-slate-400 focus:border-slate-400"
                />
                <button
                  type="button"
                  className="grid size-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                  aria-label="Clear palette search"
                  title="Clear search"
                  onClick={() => onPaletteQueryChange("")}
                >
                  <X className="size-3" />
                </button>
              </div>
            ) : null}
            <CmsBuilderPalette
              paletteTab={paletteTab}
              query={paletteQuery}
              disabled={disabled}
              paletteGroups={paletteGroups}
              groupedDefinitions={groupedDefinitions}
              groupedSourceDefinitions={groupedSourceDefinitions}
              groupedBlocks={groupedBlocks}
              fixedComponentTypes={fixedComponentTypes}
              collapsedGroups={collapsedPaletteGroups}
              onToggleGroup={onTogglePaletteGroup}
              onAddBlock={onAddBlock}
              onMessage={onMessage}
            />
          </>
        ) : null}
        {leftTab === "sections" && sectionPaletteTab === "page-sections" ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ComponentTree
              nodes={componentTree}
              selectedId={selectedComponentId}
              expandedIds={expandedNodeIds}
              onToggle={onToggleExpandedNode}
              onSelect={onSelectNode}
            />
          </div>
        ) : null}
        {(leftTab === "components" || leftTab === "sections") &&
        (leftTab === "components"
          ? paletteTab === "sections"
          : sectionPaletteTab === "sections") ? (
          <div className="border-t border-slate-200 pt-4">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Reusable
            </p>
            <label htmlFor="cms-reusable-section-preset" className="sr-only">
              Reusable section preset
            </label>
            <select
              id="cms-reusable-section-preset"
              aria-label="Reusable section preset"
              className="h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-600"
              value={presetId}
              onChange={(event) => onPresetIdChange(event.target.value)}
            >
              <option value="">Select reusable section</option>
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="mt-2 h-8 w-full rounded border border-slate-200 text-xs hover:bg-slate-50"
              onClick={onAppendPreset}
              disabled={disabled || !presetId}
            >
              Add reusable section
            </button>
            <input
              aria-label="New reusable section name"
              className="mt-3 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs"
              value={presetName}
              onChange={(event) => onPresetNameChange(event.target.value)}
              placeholder="New reusable section name"
            />
            <button
              type="button"
              className="mt-2 h-8 w-full rounded bg-primary text-xs font-medium text-primary-foreground"
              onClick={onSavePreset}
              disabled={disabled}
            >
              Save reusable section
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
