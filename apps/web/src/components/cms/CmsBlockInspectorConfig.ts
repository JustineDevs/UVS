export const LAYOUT_FIELDS = [
  ["maxWidth", "Max width"],
  ["minHeight", "Min height"],
  ["paddingBlock", "Vertical padding"],
  ["paddingInline", "Horizontal padding"],
  ["marginBlock", "Vertical margin"],
  ["marginInline", "Horizontal margin"],
  ["display", "Display"],
  ["position", "Position"],
  ["inset", "Inset"],
  ["fontSize", "Font size"],
  ["fontWeight", "Font weight"],
  ["color", "Text color"],
  ["backgroundColor", "Background"],
  ["borderRadius", "Radius"],
  ["gap", "Gap"],
  ["gridTemplateColumns", "Grid columns"],
  ["alignItems", "Align items"],
  ["justifyContent", "Justify content"],
  ["boxShadow", "Shadow"],
  ["backgroundSize", "Background size"],
  ["backgroundPosition", "Background position"],
] as const;

export function propertyLabel(key: string) {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (value) => value.toUpperCase())
    .replace(/^Col(\d)/, "Column $1");
}

export const inspectorLabelClass = "block text-[11px] font-medium text-slate-600";
export const inspectorInputClass = "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";
export const inspectorTextareaClass = "mt-1 min-h-20 w-full resize-y rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-5 text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";
export const inspectorSelectClass = inspectorInputClass;
