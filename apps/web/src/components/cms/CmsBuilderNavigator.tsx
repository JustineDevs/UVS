import { X } from "lucide-react";
import { ComponentTree, type ComponentNode } from "./CmsBuilderTree";

export function CmsBuilderNavigator({
  nodes,
  selectedId,
  expandedIds,
  onToggle,
  onSelect,
  onClose,
}: {
  nodes: ComponentNode[];
  selectedId: string | null;
  expandedIds: Set<string>;
  onToggle: (_id: string) => void;
  onSelect: (_node: ComponentNode) => void;
  onClose: () => void;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto border-t border-slate-200 bg-white p-3">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Navigator
          </p>
          <p className="mt-1 text-[10px] text-slate-400">Page structure</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="grid size-6 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close Navigator"
          title="Close Navigator"
        >
          <X className="size-3" />
        </button>
      </div>
      <ComponentTree
        nodes={nodes}
        selectedId={selectedId}
        expandedIds={expandedIds}
        onToggle={onToggle}
        onSelect={onSelect}
      />
    </div>
  );
}
