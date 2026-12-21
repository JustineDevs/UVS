"use client";

import type { CmsBlock, CmsComponentInstance } from "@universal-music-store/platform-data";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  selected: CmsBlock;
  selectedInstance: CmsComponentInstance | null;
  disabled: boolean;
  isFixed: boolean;
  index: number;
  blockCount: number;
  onMove: (_delta: number) => void;
  onRemove: () => void;
};

export function CmsInspectorStructurePanel({
  selected,
  selectedInstance,
  disabled,
  isFixed,
  index,
  blockCount,
  onMove,
  onRemove,
}: Props) {
  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="mb-3">
          <p className="text-xs font-semibold text-slate-900">Structure</p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            Reorder this block or remove it from the page.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-label="Move selected block left"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
            onClick={() => onMove(-1)}
            disabled={disabled || isFixed || index === 0}
          >
            <ChevronLeft className="size-3.5" />
            <span>Move left</span>
          </button>
          <button
            type="button"
            aria-label="Move selected block right"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-30"
            onClick={() => onMove(1)}
            disabled={disabled || isFixed || index === blockCount - 1}
          >
            <ChevronRight className="size-3.5" />
            <span>Move right</span>
          </button>
        </div>
      </div>
      <button
        type="button"
        className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-red-200 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
        onClick={onRemove}
        disabled={disabled || Boolean(selectedInstance) || isFixed}
      >
        Remove component
      </button>
      <span className="sr-only">Selected component: {selected.id}</span>
    </>
  );
}
