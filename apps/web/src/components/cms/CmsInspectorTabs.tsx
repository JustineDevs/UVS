import {
  Box,
  FileText,
  Layers,
  Paintbrush,
  Settings2,
  Smartphone,
} from "lucide-react";

export type CmsInspectorTab =
  | "content"
  | "layout"
  | "style"
  | "responsive"
  | "advanced"
  | "code"
  | "settings";

const TABS = [
  ["content", "Content", FileText],
  ["style", "Style", Paintbrush],
  ["layout", "Layout", Layers],
  ["responsive", "Responsive", Smartphone],
  ["advanced", "Advanced", Settings2],
  ["settings", "Page", Box],
] as const satisfies ReadonlyArray<
  readonly [Exclude<CmsInspectorTab, "code">, string, typeof FileText]
>;

export function CmsInspectorTabs({
  value,
  onChange,
}: {
  value: CmsInspectorTab;
  onChange: (_tab: CmsInspectorTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Element inspector"
      className="grid shrink-0 grid-cols-3 gap-1 border-b border-slate-200 bg-white px-3 py-2 shadow-[0_1px_0_rgba(15,23,42,0.03)]"
    >
      <span className="col-span-3 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
        Inspector
      </span>
      {TABS.map(([tab, label, Icon]) => (
        <button
          key={tab}
          type="button"
          onClick={() => onChange(tab)}
          role="tab"
          aria-selected={value === tab}
          className={`inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[11px] transition-colors ${value === tab ? "bg-slate-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"}`}
        >
          <Icon className="size-3" />
          {label}
        </button>
      ))}
    </div>
  );
}
