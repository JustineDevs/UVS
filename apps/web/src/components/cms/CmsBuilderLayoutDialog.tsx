type Props = {
  leftOpen: boolean;
  rightOpen: boolean;
  navigatorVisible: boolean;
  onApplyLayout: (_showLeft: boolean, _showRight: boolean) => void;
  onToggleNavigator: () => void;
};

const LAYOUTS = [
  ["Canvas focus", "Full-width canvas", false, false],
  ["Pages + canvas", "Keep page navigation open", true, false],
  ["Canvas + inspector", "Keep the selected element inspector open", false, true],
  ["Split workspace", "Show navigation and inspector", true, true],
] as const;

export function CmsBuilderLayoutDialog({
  leftOpen,
  rightOpen,
  navigatorVisible,
  onApplyLayout,
  onToggleNavigator,
}: Props) {
  return (
    <div
      role="dialog"
      aria-label="Canvas layout options"
      className="absolute left-0 top-full z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-2xl"
    >
      <div className="mb-2 border-b border-slate-100 px-1 pb-2">
        <p className="text-xs font-semibold text-slate-900">Canvas layout</p>
        <p className="mt-1 text-[11px] leading-4 text-slate-500">
          Choose which workspace panels stay visible while editing.
        </p>
      </div>
      <div className="space-y-1">
        {LAYOUTS.map(([label, description, showLeft, showRight]) => (
          <button
            key={label}
            type="button"
            onClick={() => onApplyLayout(showLeft, showRight)}
            className={`flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 ${leftOpen === showLeft && rightOpen === showRight ? "bg-slate-100" : ""}`}
          >
            <span className="mt-0.5 grid size-4 shrink-0 grid-cols-2 gap-0.5 rounded border border-slate-300 p-0.5">
              <span className={showLeft ? "bg-slate-500" : "bg-slate-200"} />
              <span className={showRight ? "bg-slate-500" : "bg-slate-200"} />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium text-slate-800">{label}</span>
              <span className="mt-0.5 block text-[10px] leading-4 text-slate-500">{description}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-3 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between gap-3 px-1">
          <div>
            <p className="text-xs font-medium text-slate-800">Navigator</p>
            <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
              Show the page structure when arranging sections.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleNavigator}
            className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${navigatorVisible ? "bg-slate-900 text-white hover:bg-slate-800" : "border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
            aria-pressed={navigatorVisible}
          >
            {navigatorVisible ? "Visible" : "Show"}
          </button>
        </div>
      </div>
    </div>
  );
}
