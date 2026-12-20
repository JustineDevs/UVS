"use client";

import { useEffect, type RefObject } from "react";

type CmsPreviewFrameSyncOptions = {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  previewUrl: string;
  leftTab: string;
  refreshCssVariables: () => void;
  applyEditorFrameState: () => void;
};

export function useCmsPreviewFrameSync({
  iframeRef,
  previewUrl,
  leftTab,
  refreshCssVariables,
  applyEditorFrameState,
}: CmsPreviewFrameSyncOptions) {
  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    const onLoad = () => {
      refreshCssVariables();
      applyEditorFrameState();
    };
    frame.addEventListener("load", onLoad);
    if (frame.contentWindow) {
      refreshCssVariables();
      applyEditorFrameState();
    }
    return () => frame.removeEventListener("load", onLoad);
  }, [applyEditorFrameState, iframeRef, previewUrl, refreshCssVariables]);

  useEffect(() => {
    if (leftTab === "configuration") refreshCssVariables();
  }, [leftTab, refreshCssVariables]);

  useEffect(() => {
    applyEditorFrameState();
  }, [applyEditorFrameState, previewUrl]);
}
