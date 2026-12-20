"use client";

import type { CmsPreviewTarget } from "./cms-preview-selection";
import { inspectorInputClass, inspectorLabelClass } from "./CmsBlockInspectorFields";

const ATTRIBUTES = [
  ["id", "ID"],
  ["class", "Class"],
  ["title", "Title"],
  ["role", "Role"],
  ["aria-label", "ARIA label"],
  ["aria-description", "ARIA description"],
  ["tabindex", "Tab index"],
] as const;

export function CmsInspectorAdvancedPanel({
  target,
  propsDraft,
  disabled,
  onPropsDraftChange,
  onUpdateAttribute,
  onUpdateProperties,
  onMessage,
}: {
  target: CmsPreviewTarget | null;
  propsDraft: string;
  disabled: boolean;
  onPropsDraftChange: (_value: string) => void;
  onUpdateAttribute: (_attribute: string, _value: string) => void;
  onUpdateProperties: (_properties: Record<string, unknown>) => void;
  onMessage: (_message: string) => void;
}) {
  return (
    <>
      {target?.id ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div>
            <p className="text-xs font-semibold text-slate-900">Attributes</p>
            <p className="mt-0.5 text-[10px] text-slate-400">Improve semantics and accessibility.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {ATTRIBUTES.map(([attribute, label]) => (
              <label key={attribute} className={inspectorLabelClass}>
                {label}
                <input
                  defaultValue={target.attributes?.[attribute] ?? ""}
                  className={inspectorInputClass}
                  disabled={disabled}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      event.currentTarget.blur();
                    }
                  }}
                  onBlur={(event) => onUpdateAttribute(attribute, event.target.value)}
                />
              </label>
            ))}
          </div>
        </div>
      ) : null}
      <details open className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <summary className="cursor-pointer px-3 py-3 text-xs font-semibold text-slate-900">
          Advanced JSON
        </summary>
        <textarea
          className="min-h-48 w-full rounded-b-xl border-t border-slate-200 bg-slate-50/60 p-3 font-mono text-[11px] leading-5 text-slate-700 outline-none focus:ring-2 focus:ring-slate-900/10"
          value={propsDraft}
          onChange={(event) => onPropsDraftChange(event.target.value)}
          onBlur={() => {
            try {
              const parsed = JSON.parse(propsDraft) as unknown;
              if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                onUpdateProperties(parsed as Record<string, unknown>);
                onMessage("Properties updated.");
              }
            } catch {
              onMessage("Properties must be valid JSON.");
            }
          }}
          disabled={disabled}
          aria-label="Advanced block properties JSON"
        />
      </details>
    </>
  );
}
