"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { CmsBlock } from "@universal-music-store/platform-data";
import type { ComponentNode } from "./CmsBuilderTree";

export function useCmsBuilderSelectionGuard({
  blocks,
  componentNodes,
  selectedId,
  selectedComponentId,
  setSelectedId,
  setSelectedComponentId,
}: {
  blocks: CmsBlock[];
  componentNodes: ComponentNode[];
  selectedId: string | null;
  selectedComponentId: string | null;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setSelectedComponentId: Dispatch<SetStateAction<string | null>>;
}) {
  useEffect(() => {
    if (!selectedId || !blocks.some((block) => block.id === selectedId)) {
      if (selectedId) setSelectedId(null);
    }
    if (
      selectedComponentId &&
      !selectedComponentId.startsWith("cms-dom-") &&
      !componentNodes.some((node) => node.id === selectedComponentId)
    ) {
      setSelectedComponentId(null);
    }
  }, [blocks, componentNodes, selectedComponentId, selectedId, setSelectedComponentId, setSelectedId]);
}

export function useCmsPropsDraft(selectedEditorBlock: CmsBlock | null | undefined) {
  const [propsDraft, setPropsDraft] = useState("");

  useEffect(() => {
    setPropsDraft(
      selectedEditorBlock
        ? JSON.stringify(selectedEditorBlock.props, null, 2)
        : "",
    );
  }, [selectedEditorBlock]);

  return { propsDraft, setPropsDraft };
}
