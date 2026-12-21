"use client";

import type {
  CmsBlock,
  CmsComponentDefinition,
  CmsComponentInstance,
} from "@universal-music-store/platform-data";
import type { SensorDescriptor, SensorOptions } from "@dnd-kit/core";
import type {
  DragEvent as ReactDragEvent,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from "react";
import type { CSSProperties } from "react";
import type { StyleTheme } from "@/lib/visual-editor/style-manager";
import type { VisualComponentDefinition } from "@/lib/visual-editor/component-definitions";
import type { CmsPreviewTarget } from "./cms-preview-selection";
import type { ComponentNode } from "./CmsBuilderTree";
import { LayoutFields } from "./CmsBlockInspectorFields";
import {
  inspectorInputClass,
  inspectorLabelClass,
  inspectorSelectClass,
} from "./CmsBlockInspectorConfig";
import { CmsInspectorAdvancedPanel } from "./CmsInspectorAdvancedPanel";
import { CmsInspectorContentPanel } from "./CmsInspectorContentPanel";
import { CmsInspectorElementProperties } from "./CmsInspectorElementProperties";
import { CmsInspectorSlotsPanel } from "./CmsInspectorSlotsPanel";
import { CmsInspectorStructurePanel } from "./CmsInspectorStructurePanel";
import { CmsInspectorTabs, type CmsInspectorTab } from "./CmsInspectorTabs";
import { X } from "lucide-react";

type Props = {
  rightPaneWidth: number;
  onResizeStart: (_event: ReactPointerEvent<HTMLButtonElement>) => void;
  onResizeKeyDown: (_event: ReactKeyboardEvent<HTMLButtonElement>) => void;
  rightTab: CmsInspectorTab;
  onTabChange: (_tab: CmsInspectorTab) => void;
  selected: CmsBlock | null;
  selectedComponent?: ComponentNode;
  selectedInstance: CmsComponentInstance | null;
  visibleSelectedPreview: CmsPreviewTarget | null;
  selectedEditorBlock: CmsBlock | null;
  selectedDefinition?: CmsComponentDefinition;
  selectedVisualDefinition?: VisualComponentDefinition;
  selectedComponentId: string | null;
  selectedFocus?: ComponentNode;
  componentDefinitions: CmsComponentDefinition[];
  disabled: boolean;
  labels: Record<string, string>;
  isSelectedFixed: boolean;
  selectedIndex: number;
  blockCount: number;
  settings?: ReactNode;
  pageBody?: string;
  onPageBodyChange?: (_body: string) => void;
  clearSelection: () => void;
  propsDraft: string;
  onPropsDraftChange: (_value: string) => void;
  onDomMutation: (_property: string, _value: string) => void;
  onPropertyChange: (_key: string, _value: unknown) => void;
  onVariantChange: (_variantId: string) => void;
  sensors: SensorDescriptor<SensorOptions>[];
  onDropSlot: (_event: ReactDragEvent<HTMLDivElement>, _slotName: string) => void;
  onMoveInstance: (_slotName: string, _index: number, _delta: number) => void;
  onRemoveInstance: (_slotName: string, _index: number) => void;
  onSelectInstance: (_id: string) => void;
  onPickMedia: (_target: string) => void;
  onLayoutChange: (_layout: Record<string, unknown>) => void;
  onAccessibilityChange: (_accessibility: Record<string, unknown>) => void;
  styleState: string;
  onStyleStateChange: (_state: string) => void;
  styleTheme: StyleTheme;
  onStyleThemeChange: (_theme: StyleTheme) => void;
  onAdvancedAttribute: (_attribute: string, _value: string) => void;
  onAdvancedProperties: (_properties: Record<string, unknown>) => void;
  onMessage: (_message: string) => void;
  onMove: (_delta: number) => void;
  onRemove: () => void;
  message: string | null;
};

export function CmsInspectorPanel({
  rightPaneWidth,
  onResizeStart,
  onResizeKeyDown,
  rightTab,
  onTabChange,
  selected,
  selectedComponent,
  selectedInstance,
  visibleSelectedPreview,
  selectedEditorBlock,
  selectedDefinition,
  selectedVisualDefinition,
  selectedComponentId,
  selectedFocus,
  componentDefinitions,
  disabled,
  labels,
  isSelectedFixed,
  selectedIndex,
  blockCount,
  settings,
  pageBody,
  onPageBodyChange,
  clearSelection,
  propsDraft,
  onPropsDraftChange,
  onDomMutation,
  onPropertyChange,
  onVariantChange,
  sensors,
  onDropSlot,
  onMoveInstance,
  onRemoveInstance,
  onSelectInstance,
  onPickMedia,
  onLayoutChange,
  onAccessibilityChange,
  styleState,
  onStyleStateChange,
  styleTheme,
  onStyleThemeChange,
  onAdvancedAttribute,
  onAdvancedProperties,
  onMessage,
  onMove,
  onRemove,
  message,
}: Props) {
  return (
    <>
      <button
        type="button"
        className="group z-20 hidden w-1.5 shrink-0 cursor-col-resize touch-none items-center justify-center border-l border-slate-200 bg-slate-100 hover:bg-blue-50 focus-visible:bg-blue-50 focus-visible:outline-none sm:flex"
        aria-label="Resize element inspector"
        title="Drag to resize element inspector"
        onPointerDown={onResizeStart}
        onKeyDown={onResizeKeyDown}
      >
        <span className="h-8 w-px bg-slate-300 transition-colors group-hover:bg-blue-400" />
      </button>
      <aside
        className="z-30 flex min-h-0 w-[var(--cms-pane-width)] shrink-0 flex-col overflow-hidden border-l border-slate-200 bg-slate-50/80 max-sm:absolute max-sm:right-0 max-sm:top-14 max-sm:bottom-0 max-sm:w-[min(310px,max(0px,calc(100vw_-_44px)))] max-sm:shadow-xl"
        style={{ "--cms-pane-width": `${rightPaneWidth}px` } as CSSProperties}
      >
        <CmsInspectorTabs value={rightTab} onChange={onTabChange} />
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70">
          {selected ? (
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {visibleSelectedPreview?.label ?? selectedComponent?.label ?? labels[selected.type]}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-slate-400">
                  {visibleSelectedPreview?.tagName ?? selected.type} · press Esc to close
                </p>
              </div>
              <button
                type="button"
                onClick={clearSelection}
                className="grid size-7 shrink-0 place-items-center rounded-md border border-slate-200 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                aria-label="Close inspector"
                title="Close inspector (Esc)"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : null}
          {rightTab === "settings" ? (
            <div className="p-4">{settings}</div>
          ) : rightTab === "code" ? (
            <div className="space-y-3 p-4">
              <div>
                <p className="text-xs font-medium text-slate-700">Page body</p>
                <p className="mt-1 text-[11px] leading-4 text-slate-500">
                  This source is sanitized before storefront rendering. Save after editing to publish the page body.
                </p>
              </div>
              {onPageBodyChange ? (
                <textarea
                  className="min-h-[420px] w-full rounded border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-5 text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus:border-blue-500"
                  value={pageBody ?? ""}
                  onChange={(event) => onPageBodyChange(event.target.value)}
                  disabled={disabled}
                  spellCheck={false}
                  aria-label="Page body source"
                />
              ) : (
                <p className="rounded border border-slate-200 bg-slate-50 p-3 text-[11px] leading-4 text-slate-500">
                  Homepage content is managed by structured components and has no raw page body.
                </p>
              )}
            </div>
          ) : selected ? (
            <div className="space-y-4 p-4">
              {visibleSelectedPreview?.id && (rightTab === "content" || rightTab === "style") ? (
                <CmsInspectorElementProperties
                  target={visibleSelectedPreview}
                  tab={rightTab}
                  disabled={disabled}
                  onMutation={onDomMutation}
                />
              ) : null}
              <div className={rightTab === "content" ? "" : "hidden"}>
                <label className={inspectorLabelClass}>
                  Element
                  <input
                    className={inspectorInputClass}
                    value={selectedComponent?.label ?? labels[selected.type]}
                    readOnly
                  />
                </label>
                {selectedInstance ? (
                  <p className="rounded bg-slate-50 px-2.5 py-2 text-[11px] leading-4 text-slate-500">
                    Editing an instance inside {labels[selected.type]}. Structure and style remain owned by the main component.
                  </p>
                ) : null}
                {selectedDefinition ? (
                  <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">Component settings</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">{selectedDefinition.name}</p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500">Instance</span>
                    </div>
                    <label className={inspectorLabelClass}>
                      Variant
                      <select
                        className={inspectorSelectClass}
                        value={selectedEditorBlock?.variantId ?? selectedDefinition.defaultVariantId ?? ""}
                        onChange={(event) => onVariantChange(event.target.value)}
                        disabled={disabled || Boolean(selectedComponent?.fixed && !selectedInstance)}
                      >
                        {selectedDefinition.variants.map((variant) => (
                          <option key={variant.id} value={variant.id}>{variant.label}</option>
                        ))}
                      </select>
                    </label>
                    <CmsInspectorSlotsPanel
                      selected={selected}
                      selectedDefinition={selectedDefinition}
                      selectedEditorBlock={selectedEditorBlock}
                      selectedComponentId={selectedComponentId}
                      componentDefinitions={componentDefinitions}
                      disabled={disabled}
                      sensors={sensors}
                      onDropSlot={onDropSlot}
                      onMoveInstance={onMoveInstance}
                      onRemoveInstance={onRemoveInstance}
                      onSelectInstance={onSelectInstance}
                    />
                    <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] leading-4 text-slate-500">
                      Structure and style tokens are owned by the main component. This instance can change props, slots, and its selected variant.
                    </p>
                  </div>
                ) : null}
              </div>
              {rightTab === "content" ? (
                <CmsInspectorContentPanel
                  selected={selected}
                  selectedEditorBlock={selectedEditorBlock}
                  selectedDefinition={selectedDefinition}
                  selectedVisualDefinition={selectedVisualDefinition}
                  focus={selectedFocus}
                  disabled={disabled}
                  onPickMedia={onPickMedia}
                  onChange={onPropertyChange}
                />
              ) : null}
              {rightTab === "layout" || rightTab === "style" || rightTab === "responsive" ? (
                <>
                  {rightTab === "style" ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                      <div className="mb-3">
                        <p className="text-xs font-semibold text-slate-900">Appearance</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">Choose where these styles apply.</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className={inspectorLabelClass}>
                          State
                          <select className={inspectorSelectClass} value={styleState} onChange={(event) => onStyleStateChange(event.target.value)} disabled={disabled}>
                            <option value="">- State -</option>
                            <option value="hover">hover</option>
                            <option value="active">active</option>
                            <option value="nth-of-type(2n)">nth-of-type(2n)</option>
                          </select>
                        </label>
                        <label className={inspectorLabelClass}>
                          Theme
                          <select className={inspectorSelectClass} value={styleTheme ?? ""} onChange={(event) => onStyleThemeChange((event.target.value || null) as StyleTheme)} disabled={disabled}>
                            <option value="">- Theme Auto -</option>
                            <option value="light">Light</option>
                            <option value="dark">Dark</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  ) : null}
                  <LayoutFields
                    block={selectedEditorBlock ?? selected}
                    disabled={disabled || Boolean(selectedComponent?.fixed && !selectedInstance)}
                    onChange={onLayoutChange}
                    onAccessibilityChange={onAccessibilityChange}
                  />
                </>
              ) : null}
              {rightTab === "advanced" ? (
                <CmsInspectorAdvancedPanel
                  target={visibleSelectedPreview}
                  propsDraft={propsDraft}
                  disabled={disabled}
                  onPropsDraftChange={onPropsDraftChange}
                  onUpdateAttribute={onAdvancedAttribute}
                  onUpdateProperties={onAdvancedProperties}
                  onMessage={onMessage}
                />
              ) : null}
              <CmsInspectorStructurePanel
                selected={selected}
                selectedInstance={selectedInstance}
                disabled={disabled}
                isFixed={isSelectedFixed}
                index={selectedIndex}
                blockCount={blockCount}
                onMove={onMove}
                onRemove={onRemove}
              />
            </div>
          ) : (
            <div className="m-3 flex items-start gap-2 rounded border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-500" role="alert">
              <button type="button" className="grid size-6 shrink-0 place-items-center rounded hover:bg-white" aria-label="Close" title="Close" onClick={clearSelection}>
                <X className="size-3.5" />
              </button>
              <span><strong className="font-semibold text-slate-700">No selected element!</strong>{" "}Click on an element to edit.</span>
            </div>
          )}
          {message ? <p className="mx-4 rounded bg-slate-100 px-2.5 py-2 text-[11px] text-slate-500" role="status">{message}</p> : null}
        </div>
      </aside>
    </>
  );
}
