"use client";

import type {
  CmsBlock,
  CmsComponentDefinition,
} from "@universal-music-store/platform-data";
import { FileText } from "lucide-react";
import type { VisualComponentDefinition } from "@/lib/visual-editor/component-definitions";
import {
  BlockPropertyFields,
  VisualPropertyFields,
} from "./CmsBlockInspectorFields";
import type { ComponentNode } from "./CmsBuilderTree";

type Props = {
  selected: CmsBlock;
  selectedEditorBlock: CmsBlock | null;
  selectedDefinition?: CmsComponentDefinition;
  selectedVisualDefinition?: VisualComponentDefinition;
  focus?: ComponentNode;
  disabled: boolean;
  onPickMedia: (_target: string) => void;
  onChange: (_key: string, _value: unknown) => void;
};

export function CmsInspectorContentPanel({
  selected,
  selectedEditorBlock,
  selectedDefinition,
  selectedVisualDefinition,
  focus,
  disabled,
  onPickMedia,
  onChange,
}: Props) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <p className="text-xs font-semibold text-slate-900">Content controls</p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            Edit the selected component
          </p>
        </div>
        <FileText className="size-4 text-slate-300" aria-hidden="true" />
      </div>
      {selectedVisualDefinition && selectedEditorBlock ? (
        <VisualPropertyFields
          block={selectedEditorBlock}
          definition={selectedVisualDefinition}
          disabled={disabled}
          onPickMedia={onPickMedia}
          onChange={onChange}
        />
      ) : (
        <BlockPropertyFields
          block={selectedEditorBlock ?? selected}
          definition={selectedDefinition}
          disabled={disabled}
          focus={focus}
          onPickMedia={onPickMedia}
          onChange={onChange}
        />
      )}
    </div>
  );
}
