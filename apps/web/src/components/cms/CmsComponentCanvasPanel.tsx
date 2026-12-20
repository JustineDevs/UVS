"use client";

import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { CmsBlock, CmsComponentDefinition } from "@universal-music-store/platform-data";
import { Plus } from "lucide-react";

export function CmsComponentCanvasPanel({
  definition,
  draft,
  draftDefinition,
  variantId,
  setDraft,
  setVariantId,
  visualRef,
  visualDocument,
  variantPreviewDocuments,
  visualBlock,
  savePending,
  componentStatuses,
  componentDefinitions,
  selectedEditorBlock,
  hasSelectedInstance,
  disabled,
  onBackToPage,
  onUpdateVisualProp,
  onAddInstanceToSlot,
  onSave,
  onPublish,
  onUseVariant,
}: {
  definition: CmsComponentDefinition;
  draft: string;
  draftDefinition: CmsComponentDefinition | null;
  variantId: string | null;
  setDraft: Dispatch<SetStateAction<string>>;
  setVariantId: Dispatch<SetStateAction<string | null>>;
  visualRef: MutableRefObject<HTMLIFrameElement | null>;
  visualDocument: string;
  variantPreviewDocuments: Map<string, string>;
  visualBlock: CmsBlock | null;
  savePending: boolean;
  componentStatuses: Record<string, string>;
  componentDefinitions: CmsComponentDefinition[];
  selectedEditorBlock: CmsBlock | null;
  hasSelectedInstance: boolean;
  disabled: boolean;
  onBackToPage: () => void;
  onUpdateVisualProp: (_key: string, _value: string) => void;
  onAddInstanceToSlot: (_slotName: string, _componentId: string) => void;
  onSave: () => void;
  onPublish: () => void;
  onUseVariant: (_variantId: string) => void;
}) {
  const editableDraft = draftDefinition ?? definition;
  const updateDraft = (update: (_next: CmsComponentDefinition) => void) => {
    try {
      const next = JSON.parse(draft) as CmsComponentDefinition;
      update(next);
      setDraft(JSON.stringify(next, null, 2));
    } catch {
      // Keep invalid JSON in the code editor until it is repaired.
    }
  };

  return (
    <div className="w-full space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Main component
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              {definition.name}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
              {definition.description}
            </p>
          </div>
          <button
            type="button"
            className="h-8 rounded border border-slate-200 px-3 text-xs text-slate-600 hover:bg-slate-50"
            onClick={onBackToPage}
          >
            Back to page
          </button>
        </div>
        <div className="mt-5 grid gap-3 lg:grid-cols-[1.2fr_.8fr]">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Structure
            </p>
            <code className="mt-2 block rounded bg-slate-900 px-3 py-3 text-xs text-slate-100">
              {definition.structure}
            </code>
            <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Semantic custom properties
            </p>
            <div className="mt-2 grid gap-1 text-xs text-slate-600">
              {Object.entries(definition.styleTokens).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-3">
                  <span>--cms-{key}</span>
                  <code className="text-slate-400">{value}</code>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 bg-white p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Props and slots
            </p>
            <div className="mt-2 space-y-2">
              {definition.props.map((item) => (
                <div key={item.key} className="rounded border border-slate-100 px-2.5 py-2">
                  <div className="text-xs font-medium text-slate-700">{item.label}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {item.key} · {item.type}
                  </div>
                  <input
                    className="mt-2 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
                    value={String(
                      (editableDraft.variants.find((variant) => variant.id === variantId)?.props ?? {})[
                        item.key
                      ] ?? item.defaultValue ?? "",
                    )}
                    onChange={(event) => onUpdateVisualProp(item.key, event.target.value)}
                    disabled={disabled}
                    aria-label={item.label}
                  />
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <p className="text-[10px] text-slate-500">Style tokens</p>
              {Object.entries(editableDraft.styleTokens).map(([key, value]) => (
                <label key={key} className="block text-[10px] text-slate-500">
                  --cms-{key}
                  <input
                    className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
                    value={value}
                    onChange={(event) =>
                      updateDraft((next) => {
                        next.styleTokens = { ...next.styleTokens, [key]: event.target.value };
                      })
                    }
                    disabled={disabled}
                  />
                </label>
              ))}
              <label className="flex items-center gap-2 text-[10px] text-slate-500">
                <input
                  type="checkbox"
                  checked={Boolean(editableDraft.responsive)}
                  onChange={(event) =>
                    updateDraft((next) => {
                      next.responsive = event.target.checked;
                    })
                  }
                  disabled={disabled}
                />
                Responsive component
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {definition.slots.length ? (
                definition.slots.map((slot) => (
                  <div
                    key={slot.name}
                    className="flex w-full flex-wrap items-center gap-1.5 rounded border border-slate-100 bg-slate-50 px-2 py-2"
                  >
                    <span className="mr-auto text-[10px] text-slate-600">
                      {slot.label}{slot.multiple ? " · multiple" : ""}
                    </span>
                    {selectedEditorBlock?.componentId === definition.id ? (
                      (slot.allowedComponentIds?.length
                        ? slot.allowedComponentIds
                        : componentDefinitions.map((item) => item.id)
                      ).map((componentId) => {
                        const child = componentDefinitions.find((item) => item.id === componentId);
                        return child ? (
                          <button
                            key={componentId}
                            type="button"
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] text-slate-600 hover:border-slate-400 hover:text-slate-900"
                            onClick={() => onAddInstanceToSlot(slot.name, componentId)}
                          >
                            <Plus className="mr-1 inline size-3" />
                            {child.name}
                          </button>
                        ) : null;
                      })
                    ) : (
                      <span className="text-[10px] text-slate-400">Select this instance to populate</span>
                    )}
                  </div>
                ))
              ) : (
                <span className="text-xs text-slate-400">No slots</span>
              )}
            </div>
          </div>
        </div>
        <div className="mt-4 rounded-md border border-slate-200 bg-slate-950 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Component definition
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Edit the reusable structure, props, slots, variants, and tokens. Changes apply to future instances.
              </p>
            </div>
            <button
              type="button"
              className="h-8 shrink-0 rounded bg-white px-3 text-xs font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-50"
              onClick={onSave}
              disabled={disabled || savePending}
            >
              {savePending ? "Saving..." : "Save definition"}
            </button>
            <button
              type="button"
              className="h-8 shrink-0 rounded border border-slate-600 px-3 text-xs font-medium text-slate-100 hover:bg-slate-800 disabled:opacity-50"
              onClick={onPublish}
              disabled={disabled || savePending || componentStatuses[definition.id] === "published"}
            >
              {componentStatuses[definition.id] === "published" ? "Published" : "Publish version"}
            </button>
          </div>
          {visualBlock ? (
            <div className="mt-4 rounded-lg border border-slate-700 bg-white p-3 text-slate-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Visual component canvas
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Edit the isolated DOM directly. Text changes update the selected reusable variant.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1" role="tablist" aria-label="Component variants">
                  {definition.variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      role="tab"
                      aria-selected={visualBlock.variantId === variant.id}
                      className={`rounded border px-2 py-1 text-[10px] ${visualBlock.variantId === variant.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                      onClick={() => setVariantId(variant.id)}
                    >
                      {variant.label}
                    </button>
                  ))}
                </div>
              </div>
              <iframe
                ref={visualRef}
                title="Isolated component definition canvas"
                className="h-72 w-full rounded border border-dashed border-slate-300 bg-slate-50"
                sandbox="allow-scripts"
                srcDoc={visualDocument}
              />
              <p className="mt-2 text-[10px] text-slate-500">
                Editable fields are marked from the component property registry. Structure, slots, and unsupported elements remain protected.
              </p>
            </div>
          ) : null}
          <textarea
            value={editableDraft.markup ?? ""}
            onChange={(event) => updateDraft((next) => { next.markup = event.target.value || undefined; })}
            spellCheck={false}
            className="mt-3 min-h-32 w-full resize-y rounded border border-slate-700 bg-slate-900 p-3 font-mono text-xs leading-5 text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
            aria-label="Component HTML"
            placeholder="Optional sanitized component HTML"
          />
          <textarea
            value={editableDraft.styles ?? ""}
            onChange={(event) => updateDraft((next) => { next.styles = event.target.value || undefined; })}
            spellCheck={false}
            className="mt-3 min-h-32 w-full resize-y rounded border border-slate-700 bg-slate-900 p-3 font-mono text-xs leading-5 text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
            aria-label="Component CSS"
            placeholder="Optional sanitized component CSS"
          />
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            className="mt-3 min-h-72 w-full resize-y rounded border border-slate-700 bg-slate-900 p-3 font-mono text-xs leading-5 text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
            aria-label="Main component definition JSON"
          />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {definition.variants.map((variant) => (
          <article key={variant.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-medium text-slate-800">{variant.label}</h3>
              <span className="text-[10px] text-slate-400">{variant.id}</span>
            </div>
            <div className="min-h-32 overflow-hidden bg-slate-50 p-4">
              <iframe
                title={`${variant.label} component definition preview`}
                className="h-32 w-full rounded border border-slate-200 bg-white"
                sandbox="allow-scripts"
                srcDoc={variantPreviewDocuments.get(variant.id) ?? ""}
              />
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <p className="text-[10px] text-slate-400">Definition variant</p>
              <button
                type="button"
                className="h-7 rounded border border-slate-200 px-2 text-[10px] font-medium text-slate-600 hover:bg-slate-50"
                onClick={() => onUseVariant(variant.id)}
              >
                {hasSelectedInstance ? "Use on instance" : "Add to page"}
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
