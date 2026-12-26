"use client";

import { useEffect, type MutableRefObject, type RefObject } from "react";
import type { CmsBlock } from "@universal-music-store/platform-data";
import { cmsBlocksToTree } from "@universal-music-store/platform-data";
import { cmsPreviewTargetOrigin } from "@/lib/cms-preview-frame";

type UseCmsPreviewDraftSyncOptions = {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  sendDraftRef: MutableRefObject<(() => void) | null>;
  previewReadyRef: MutableRefObject<boolean>;
  selectionEpochRef: MutableRefObject<number>;
  blocks: CmsBlock[];
  pageBody?: string;
  previewMode: "home" | "page";
  previewOrigin: string;
  previewUrl: string;
  selectedId: string | null;
  selectedComponentId: string | null;
};

export function useCmsPreviewDraftSync({
  iframeRef,
  sendDraftRef,
  previewReadyRef,
  selectionEpochRef,
  blocks,
  pageBody,
  previewMode,
  previewOrigin,
  previewUrl,
  selectedId,
  selectedComponentId,
}: UseCmsPreviewDraftSyncOptions): void {
  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame || !previewUrl) return;

    const sendDraft = () => {
      const targetOrigin = cmsPreviewTargetOrigin(frame, previewOrigin);
      frame.contentWindow?.postMessage(
        {
          source: "cms-builder-draft",
          mode: previewMode,
          pageBody: pageBody ?? "",
          blocks,
          tree: cmsBlocksToTree(blocks),
        },
        targetOrigin,
      );
      frame.contentWindow?.postMessage(
        {
          source: "cms-builder-select",
          id: selectedId ? (selectedComponentId ?? selectedId) : null,
          selectionEpoch: selectionEpochRef.current,
        },
        targetOrigin,
      );
    };

    sendDraftRef.current = sendDraft;
    previewReadyRef.current = false;
    const onLoad = () => {
      previewReadyRef.current = true;
      sendDraft();
    };
    frame.addEventListener("load", onLoad);
    sendDraft();
    return () => {
      previewReadyRef.current = false;
      frame.removeEventListener("load", onLoad);
      if (sendDraftRef.current === sendDraft) sendDraftRef.current = null;
    };
  }, [
    blocks,
    iframeRef,
    pageBody,
    previewMode,
    previewOrigin,
    previewUrl,
    selectedComponentId,
    selectedId,
    selectionEpochRef,
    sendDraftRef,
    previewReadyRef,
  ]);
}
