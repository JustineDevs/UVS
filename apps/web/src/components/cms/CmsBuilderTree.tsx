"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  X,
} from "lucide-react";

export type ComponentNode = {
  id: string;
  label: string;
  blockId: string;
  depth: number;
  fixed?: boolean;
  propertyKey?: string;
  arrayIndex?: number;
  children?: ComponentNode[];
};

export function ComponentTree({
  nodes,
  selectedId,
  onSelect,
  expandedIds,
  onToggle,
}: {
  nodes: ComponentNode[];
  selectedId: string | null;
  onSelect: (_node: ComponentNode) => void;
  expandedIds: Set<string>;
  onToggle: (_id: string) => void;
}) {
  return (
    <div className="space-y-0.5">
      {nodes.map((node) => (
        <div key={node.id}>
          <div
            className={`flex min-h-7 items-center rounded text-xs transition-colors ${selectedId === node.id ? "bg-slate-100" : "hover:bg-slate-50"}`}
            style={{ paddingLeft: `${8 + node.depth * 16}px` }}
          >
            {node.children?.length ? (
              <button
                type="button"
                onClick={() => onToggle(node.id)}
                className="grid size-6 shrink-0 place-items-center rounded text-slate-400 hover:text-slate-700"
                aria-label={`${expandedIds.has(node.id) ? "Collapse" : "Expand"} ${node.label}`}
                aria-expanded={expandedIds.has(node.id)}
              >
                {expandedIds.has(node.id) ? (
                  <ChevronDown className="size-3" />
                ) : (
                  <ChevronRight className="size-3" />
                )}
              </button>
            ) : (
              <span className="size-6 shrink-0" aria-hidden="true" />
            )}
            <button
              type="button"
              onClick={() => onSelect(node)}
              className={`flex min-w-0 flex-1 items-center gap-2 rounded px-1.5 py-1.5 text-left ${selectedId === node.id ? "font-medium text-slate-900" : "text-slate-600 hover:text-slate-900"}`}
            >
              <span
                className="size-1.5 shrink-0 rounded-full bg-slate-300"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate">{node.label}</span>
              {node.fixed ? (
                <span className="text-[9px] text-slate-400">global</span>
              ) : null}
            </button>
          </div>
          {node.children?.length && expandedIds.has(node.id) ? (
            <ComponentTree
              nodes={node.children}
              selectedId={selectedId}
              onSelect={onSelect}
              expandedIds={expandedIds}
              onToggle={onToggle}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function SortableSlotItem({
  id,
  label,
  disabled,
  selected,
  onSelect,
  onMove,
  onRemove,
  canMoveUp,
  canMoveDown,
}: {
  id: string;
  label: string;
  disabled: boolean;
  selected: boolean;
  onSelect: () => void;
  onMove: (_direction: -1 | 1) => void;
  onRemove: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 shadow-sm transition-colors ${
        isDragging
          ? "z-10 border-slate-900 bg-white shadow-lg"
          : selected
            ? "border-slate-300 bg-slate-100"
            : "border-slate-200 bg-white hover:border-slate-300"
      }`}
    >
      <button
        type="button"
        className="grid size-6 shrink-0 cursor-grab place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={`Reorder ${label}`}
        title="Drag to reorder"
      >
        <GripVertical className="size-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="min-w-0 flex-1 truncate rounded-md px-1.5 py-1 text-left text-[10px] font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        onClick={onSelect}
      >
        {label}
      </button>
      <button
        type="button"
        className="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
        onClick={() => onMove(-1)}
        disabled={disabled || !canMoveUp}
        aria-label={`Move ${label} up`}
        title="Move up"
      >
        <ChevronLeft className="size-3 rotate-90" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
        onClick={() => onMove(1)}
        disabled={disabled || !canMoveDown}
        aria-label={`Move ${label} down`}
        title="Move down"
      >
        <ChevronRight className="size-3 rotate-90" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-30"
        onClick={onRemove}
        disabled={disabled}
        aria-label={`Remove ${label}`}
        title="Remove"
      >
        <X className="size-3" aria-hidden="true" />
      </button>
    </div>
  );
}
