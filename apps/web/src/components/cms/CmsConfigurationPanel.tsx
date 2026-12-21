import { ChevronDown, Minus, X } from "lucide-react";
import type {
  ColorPalette,
  PaletteVariableType,
} from "@/lib/visual-editor/color-palette";

type Props = {
  cssVariables: ColorPalette;
  tab: "styles" | "variables";
  query: string;
  stylesBaseOpen: boolean;
  onTabChange: (_tab: "styles" | "variables") => void;
  onQueryChange: (_query: string) => void;
  onToggleStylesBase: () => void;
};

export function CmsConfigurationPanel({
  cssVariables,
  tab,
  query,
  stylesBaseOpen,
  onTabChange,
  onQueryChange,
  onToggleStylesBase,
}: Props) {
  return (
    <div className="space-y-2">
      <div
        className="flex items-center gap-1 border-b border-slate-200 pb-2"
        role="tablist"
        aria-label="Style panels"
      >
        {(["styles", "variables"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onTabChange(item)}
            role="tab"
            aria-selected={tab === item}
            className={`rounded px-2 py-1 text-[11px] capitalize ${tab === item ? "bg-slate-100 font-medium text-slate-900" : "text-slate-500 hover:bg-slate-50"}`}
          >
            <span className="mr-1 text-slate-400">
              {item === "styles" ? "▤" : "♢"}
            </span>{" "}
            {item === "styles" ? "Styles" : "Variables"}
          </button>
        ))}
      </div>
      {tab === "styles" ? (
        <div role="tabpanel" aria-label="Styles" className="space-y-2">
          <div className="flex items-center gap-1 border-b border-slate-200 pb-2">
            <button
              type="button"
              aria-label="Collapse Base styles"
              aria-expanded={stylesBaseOpen}
              onClick={onToggleStylesBase}
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <Minus className="size-3.5" />
            </button>
            <input
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search styles"
              aria-label="Search styles"
              className="h-8 min-w-0 flex-1 rounded border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 placeholder:text-slate-400 focus:border-slate-400"
            />
            <button
              type="button"
              aria-label="Clear style search"
              disabled={!query}
              onClick={() => onQueryChange("")}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="rounded border border-slate-200">
            <button
              type="button"
              onClick={onToggleStylesBase}
              className="flex w-full items-center justify-between px-2.5 py-2 text-left text-[11px] font-medium text-slate-700"
            >
              <span>Base</span>
              <ChevronDown
                className={`size-3.5 transition-transform ${stylesBaseOpen ? "" : "-rotate-90"}`}
              />
            </button>
            {stylesBaseOpen ? (
              <div className="border-t border-slate-200 px-2.5 py-2 text-[11px] text-slate-400">
                No registered styles.
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div role="tabpanel" aria-label="Variables" className="space-y-2">
          <input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search variables"
            aria-label="Search variables"
            className="h-8 w-full rounded border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 placeholder:text-slate-400 focus:border-slate-400"
          />
          {(["font", "color", "dimensions"] as const).map(
            (type: PaletteVariableType) => {
              const variables = Object.entries(cssVariables[type]).filter(
                ([name, variable]) =>
                  `${name} ${variable.friendlyName} ${variable.value}`
                    .toLowerCase()
                    .includes(query.trim().toLowerCase()),
              );
              if (!variables.length) return null;
              return (
                <details key={type} className="rounded border border-slate-200" open>
                  <summary className="cursor-pointer px-2.5 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    {type}
                  </summary>
                  <div className="space-y-1 border-t border-slate-200 p-2">
                    {variables.map(([name, variable]) => (
                      <div key={name} className="rounded bg-slate-50 px-2 py-1.5">
                        <p className="truncate text-[11px] font-medium text-slate-700">
                          {variable.friendlyName}
                        </p>
                        <p
                          className="truncate font-mono text-[10px] text-slate-400"
                          title={name}
                        >
                          {variable.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </details>
              );
            },
          )}
        </div>
      )}
    </div>
  );
}
