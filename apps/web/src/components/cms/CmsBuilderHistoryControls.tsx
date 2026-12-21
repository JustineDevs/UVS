"use client";

import { Layers, Redo2, Undo2 } from "lucide-react";

export function CmsBuilderHistoryControls({
  disabled,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  navigatorActive,
  onOpenNavigator,
}: {
  disabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  navigatorActive: boolean;
  onOpenNavigator: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className="grid size-9 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-30"
        onClick={onUndo}
        disabled={disabled || !canUndo}
        aria-label="Undo"
        title="Undo (Ctrl/Cmd + Z)"
      >
        <Undo2 className="size-4" />
      </button>
      <button
        type="button"
        className="grid size-9 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-30"
        onClick={onRedo}
        disabled={disabled || !canRedo}
        aria-label="Redo"
        title="Redo (Ctrl/Cmd + Shift + Y)"
      >
        <Redo2 className="size-4" />
      </button>
      <button
        type="button"
        className={`grid size-8 place-items-center rounded hover:bg-slate-100 ${navigatorActive ? "bg-slate-100 text-slate-900" : ""}`}
        onClick={onOpenNavigator}
        aria-label="Open Navigator"
        title="Open Navigator"
      >
        <Layers className="size-3.5" aria-hidden="true" />
      </button>
    </>
  );
}
