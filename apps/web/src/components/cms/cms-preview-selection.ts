import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { useEffect } from "react";
import type {
  CmsBlock,
  CmsComponentInstance,
} from "@universal-music-store/platform-data";
import { cmsPreviewMessageSchema } from "@/lib/cms-component-contract";
import type { ColorPalette } from "@/lib/visual-editor/color-palette";
import {
  cmsPreviewTargetOrigin,
  isCmsPreviewMessageFromFrame,
} from "@/lib/cms-preview-frame";
import { mapCmsPreviewRectToCanvas } from "./cms-preview-geometry";
import { cmsPreviewMutationNodeId } from "./cms-page-builder-preview";

export const CMS_PAGE_DOM_SELECTION_ID = "__cms-page-dom__";

export type CmsPreviewTarget = {
  id: string;
  blockId?: string | null;
  label: string;
  rect: { x: number; y: number; width: number; height: number };
  tagName?: string;
  text?: string;
  href?: string;
  src?: string;
  style?: Record<string, string>;
  attributes?: Record<string, string>;
  parentId?: string | null;
  propertyKey?: string | null;
  arrayIndex?: number | null;
};

export type CmsPreviewSelectionNode = {
  id: string;
  blockId: string;
};

type CmsMutationShape =
  | {
      type: "insert" | "remove" | "move";
      nodeId?: string;
      parentId?: string | null;
      beforeParentId?: string | null;
      index?: number;
      slot?: string;
      node?: CmsBlock | CmsComponentInstance;
    }
  | {
      type: "set-prop" | "set-style";
      nodeId: string;
      key: string;
      before?: unknown;
      after?: unknown;
    }
  | {
      type: "set-attribute" | "set-text" | "set-html";
      nodeId: string;
      key?: string;
      before?: unknown;
      after?: unknown;
    };

export function applyPreviewMutation(
  blocks: CmsBlock[],
  nodeId: string,
  property: string,
  value: string,
) {
  const instanceId = cmsPreviewMutationNodeId(nodeId);
  let changed = false;
  const updateInstances = (
    instances: CmsComponentInstance[] | undefined,
  ): CmsComponentInstance[] | undefined => {
    if (!instances) return instances;
    return instances.map((instance) => {
      let next = instance;
      if (instance.id === instanceId) {
        next = { ...next, props: { ...next.props, [property]: value } };
        changed = true;
      }
      const slots = Object.fromEntries(
        Object.entries(next.slots ?? {}).map(([slot, children]) => [
          slot,
          updateInstances(children) ?? [],
        ]),
      );
      return { ...next, slots };
    });
  };
  const nextBlocks = blocks.map((block) => {
    if (block.id === instanceId) {
      changed = true;
      return { ...block, props: { ...block.props, [property]: value } };
    }
    const slots = Object.fromEntries(
      Object.entries(block.slots ?? {}).map(([slot, children]) => [
        slot,
        updateInstances(children) ?? [],
      ]),
    );
    return { ...block, slots };
  });
  return changed ? nextBlocks : blocks;
}

export function applyDomMutation(
  blocks: CmsBlock[],
  blockId: string,
  nodeId: string,
  property: string,
  value: string,
  visualPath?: string,
) {
  if (!blockId || !blocks.some((block) => block.id === blockId)) return blocks;
  return blocks.map((block) => {
    if (block.id !== blockId) return block;
    const domOverrides =
      block.props.domOverrides && typeof block.props.domOverrides === "object"
        ? (block.props.domOverrides as Record<string, Record<string, string>>)
        : {};
    const overrideId = visualPath ? `__visual_path:${visualPath}` : nodeId;
    return {
      ...block,
      props: {
        ...block.props,
        domOverrides: {
          ...domOverrides,
          [overrideId]: {
            ...(domOverrides[overrideId] ?? {}),
            [property]: value,
          },
        },
      },
    };
  });
}

type PreviewMessageData = {
  source: string;
  id?: string | null;
  blockId?: string | null;
  label?: string;
  rect?: CmsPreviewTarget["rect"];
  prop?: string;
  value?: string;
  tagName?: string;
  text?: string;
  href?: string;
  src?: string;
  style?: Record<string, string>;
  attributes?: Record<string, string>;
  visualPath?: string;
  parentId?: string | null;
  propertyKey?: string | null;
  arrayIndex?: number | null;
  index?: number;
  componentId?: string;
  selectionEpoch?: number;
  palette?: ColorPalette;
};

type CmsPreviewSelectionRightTabSetter = (_value: "content") => void;

export function useCmsPreviewSelection({
  iframeRef,
  canvasScrollRef,
  previewBootstrapToken,
  previewMode,
  previewOrigin,
  previewUrl,
  previewOriginRef,
  previewReadyRef,
  sendDraftRef,
  blocksRef,
  componentNodesRef,
  commitRef,
  addVisualPrimitiveRef,
  addInstanceToSlotRef,
  addBlockRef,
  selectionEpochRef,
  selectedComponentIdRef,
  selectedMessageKeyRef,
  rawPreviewRef,
  rawHoveredPreviewRef,
  remeasureFrameRef,
  zoomRef,
  setCssVariables,
  setHoveredPreview,
  setSelectedPreview,
  setSelectedId,
  setSelectedComponentId,
  setRightOpen,
  setRightTab,
  setMessage,
}: {
  iframeRef: MutableRefObject<HTMLIFrameElement | null>;
  canvasScrollRef: MutableRefObject<HTMLElement | null>;
  previewBootstrapToken?: string;
  previewMode: "home" | "page";
  previewOrigin: string;
  previewUrl: string;
  previewOriginRef: MutableRefObject<string>;
  previewReadyRef: MutableRefObject<boolean>;
  sendDraftRef: MutableRefObject<(() => void) | null>;
  blocksRef: MutableRefObject<CmsBlock[]>;
  componentNodesRef: MutableRefObject<CmsPreviewSelectionNode[]>;
  commitRef: MutableRefObject<
    ((..._args: [CmsBlock[], string?, CmsMutationShape?]) => void) | null
  >;
  addVisualPrimitiveRef: MutableRefObject<((_type: string) => void) | null>;
  addInstanceToSlotRef: MutableRefObject<
    ((_slot: string, _componentId: string) => void) | null
  >;
  addBlockRef: MutableRefObject<((_type: string) => void) | null>;
  selectionEpochRef: MutableRefObject<number>;
  selectedComponentIdRef: MutableRefObject<string | null>;
  selectedMessageKeyRef: MutableRefObject<string>;
  rawPreviewRef: MutableRefObject<CmsPreviewTarget | null>;
  rawHoveredPreviewRef: MutableRefObject<CmsPreviewTarget | null>;
  remeasureFrameRef: MutableRefObject<number | null>;
  zoomRef: MutableRefObject<number>;
  setCssVariables: (_palette: ColorPalette) => void;
  setHoveredPreview: Dispatch<SetStateAction<CmsPreviewTarget | null>>;
  setSelectedPreview: Dispatch<SetStateAction<CmsPreviewTarget | null>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setSelectedComponentId: Dispatch<SetStateAction<string | null>>;
  setRightOpen: Dispatch<SetStateAction<boolean>>;
  setRightTab: CmsPreviewSelectionRightTabSetter;
  setMessage: (_message: string | null) => void;
}) {
  useEffect(() => {
    previewOriginRef.current = previewOrigin;
  }, [previewOrigin, previewOriginRef]);

  useEffect(() => {
    const EPSILON = 1;
    const sameRect = (
      left: CmsPreviewTarget["rect"] | undefined,
      right: CmsPreviewTarget["rect"] | undefined,
    ) =>
      Boolean(
        left &&
          right &&
          Math.abs(left.x - right.x) < EPSILON &&
          Math.abs(left.y - right.y) < EPSILON &&
          Math.abs(left.width - right.width) < EPSILON &&
          Math.abs(left.height - right.height) < EPSILON,
      );
    const toCanvasRect = (rect: CmsPreviewTarget["rect"]) => {
      const frame = iframeRef.current;
      const canvas = frame?.parentElement;
      if (!frame || !canvas) return rect;
      const frameRect = frame.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      return mapCmsPreviewRectToCanvas(rect, {
        frameLeft: frameRect.left,
        frameTop: frameRect.top,
        frameWidth: frameRect.width,
        frameHeight: frameRect.height,
        clientWidth: frame.clientWidth,
        clientHeight: frame.clientHeight,
        canvasLeft: canvasRect.left,
        canvasTop: canvasRect.top,
        zoom: zoomRef.current,
      });
    };
    const setMappedPreview = (
      setter: Dispatch<SetStateAction<CmsPreviewTarget | null>>,
      target: CmsPreviewTarget | null,
    ) => {
      if (!target) {
        setter((current) => (current ? null : current));
        return;
      }
      const mapped = toCanvasRect(target.rect);
      setter((current) => {
        if (
          current?.id === target.id &&
          current.label === target.label &&
          sameRect(current.rect, mapped)
        ) {
          return current;
        }
        return { ...target, rect: mapped };
      });
    };
    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (
        !frame ||
        !previewOriginRef.current ||
        !isCmsPreviewMessageFromFrame(event, frame, previewOriginRef.current)
      )
        return;
      const parsedMessage = cmsPreviewMessageSchema.safeParse(event.data);
      if (!parsedMessage.success) return;
      const data = parsedMessage.data as PreviewMessageData;
      const { source, id, blockId, rect, label, visualPath } = data;
      if (source === "cms-preview-css-variables") {
        if (data.palette && typeof data.palette === "object")
          setCssVariables(data.palette);
        return;
      }
      if (source === "cms-preview-ready") {
        previewReadyRef.current = true;
        if (previewBootstrapToken) {
          frame.contentWindow?.postMessage(
            { source: "cms-preview-bootstrap", bootstrap: previewBootstrapToken },
            cmsPreviewTargetOrigin(frame, previewOrigin),
          );
        }
        sendDraftRef.current?.();
        return;
      }
      if (source === "cms-builder-mutation") {
        const property = typeof data.prop === "string" ? data.prop : "";
        const value = typeof data.value === "string" ? data.value : "";
        if (!id || !property || property.length > 80 || value.length > 100_000)
          return;
        const current = blocksRef.current;
        const next = applyPreviewMutation(current, id, property, value);
        if (next !== current) {
          commitRef.current?.(next, id.split("::", 1)[0], {
            type: "set-prop",
            nodeId: cmsPreviewMutationNodeId(id),
            key: property,
            after: value,
          });
          setMessage("Canvas change recorded.");
        }
        return;
      }
      if (source === "cms-builder-dom-mutation") {
        const property = typeof data.prop === "string" ? data.prop : "";
        const value = typeof data.value === "string" ? data.value : "";
        if (!id || !blockId || !property || value.length > 100_000) return;
        const current = blocksRef.current;
        const next = applyDomMutation(
          current,
          blockId,
          id,
          property,
          value,
          visualPath,
        );
        if (next !== current) {
          commitRef.current?.(next, undefined, {
            type: "set-prop",
            nodeId: blockId,
            key: "__props",
          });
          setMessage("Live element change recorded.");
        }
        return;
      }
      if (source === "cms-builder-dom-drop") {
        if (!data.componentId || !data.parentId) return;
        if (data.componentId.startsWith("visual:"))
          addVisualPrimitiveRef.current?.(data.componentId.slice(7));
        else if (data.parentId.startsWith("slot:"))
          addInstanceToSlotRef.current?.(
            data.parentId.slice(5),
            data.componentId,
          );
        else addBlockRef.current?.(data.componentId.replaceAll("-", "_"));
        return;
      }
      if (source === "cms-builder-hover") {
        if (!id || !rect) {
          rawHoveredPreviewRef.current = null;
          setHoveredPreview((current) => (current ? null : current));
          return;
        }
        const target = toPreviewTarget(data);
        rawHoveredPreviewRef.current = target;
        const mapped = toCanvasRect(rect);
        setHoveredPreview((current) => {
          if (
            current?.id === id &&
            current.label === (label ?? id) &&
            sameRect(current.rect, mapped)
          )
            return current;
          return { ...target, rect: mapped };
        });
        return;
      }
      if (source === "cms-builder-refresh") {
        if (!id || id !== selectedComponentIdRef.current || !rect) return;
        const target = toPreviewTarget(data);
        rawPreviewRef.current = target;
        setMappedPreview(setSelectedPreview, target);
        return;
      }
      if (source !== "cms-builder") return;
      const messageSelectionEpoch = data.selectionEpoch ?? 0;
      const isPageDomSelection =
        previewMode === "page" &&
        (!blockId || blockId === CMS_PAGE_DOM_SELECTION_ID);
      if (
        id &&
        messageSelectionEpoch < selectionEpochRef.current &&
        !isPageDomSelection
      )
        return;
      if (id && data.selectionEpoch !== undefined) {
        selectionEpochRef.current = Math.max(
          selectionEpochRef.current,
          data.selectionEpoch,
        );
      }
      if (!id) {
        rawPreviewRef.current = null;
        selectedMessageKeyRef.current = "";
        setSelectedPreview(null);
        setSelectedId(null);
        setSelectedComponentId(null);
        setRightOpen(false);
        return;
      }
      if (rect) {
        const target = toPreviewTarget(data);
        rawPreviewRef.current = target;
        const mapped = toCanvasRect(rect);
        const key = `${id}:${Math.round(mapped.x)}:${Math.round(mapped.y)}:${Math.round(mapped.width)}:${Math.round(mapped.height)}`;
        if (selectedMessageKeyRef.current === key) return;
        selectedMessageKeyRef.current = key;
        setSelectedPreview((current) => {
          if (
            current?.id === id &&
            current.label === (label ?? id) &&
            sameRect(current.rect, mapped)
          )
            return current;
          return { ...target, rect: mapped };
        });
      }
      const component = componentNodesRef.current.find((node) => node.id === id);
      const resolvedBlockId =
        blockId && blocksRef.current.some((block) => block.id === blockId)
          ? blockId
          : (component?.blockId ??
            (blocksRef.current.some((block) => block.id === id)
              ? id
              : previewMode === "page" &&
                  blocksRef.current.some(
                    (block) => block.id === CMS_PAGE_DOM_SELECTION_ID,
                  )
                ? CMS_PAGE_DOM_SELECTION_ID
                : null));
      if (!resolvedBlockId) return;
      setSelectedId((current) =>
        current === resolvedBlockId ? current : resolvedBlockId,
      );
      setSelectedComponentId((current) => (current === id ? current : id));
      setRightTab("content");
      setRightOpen((current) => (current ? current : true));
    };
    window.addEventListener("message", onMessage);
    const scrollContainer = canvasScrollRef.current;
    const remeasure = () => {
      if (remeasureFrameRef.current !== null) return;
      remeasureFrameRef.current = window.requestAnimationFrame(() => {
        remeasureFrameRef.current = null;
        const target = rawPreviewRef.current;
        if (target) setMappedPreview(setSelectedPreview, target);
        const hoveredTarget = rawHoveredPreviewRef.current;
        if (hoveredTarget) setMappedPreview(setHoveredPreview, hoveredTarget);
      });
    };
    scrollContainer?.addEventListener("scroll", remeasure, { passive: true });
    window.addEventListener("resize", remeasure);
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(remeasure);
    if (iframeRef.current) resizeObserver?.observe(iframeRef.current);
    if (canvasScrollRef.current) resizeObserver?.observe(canvasScrollRef.current);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener("resize", remeasure);
    visualViewport?.addEventListener("scroll", remeasure);
    return () => {
      if (remeasureFrameRef.current !== null) {
        window.cancelAnimationFrame(remeasureFrameRef.current);
        remeasureFrameRef.current = null;
      }
      window.removeEventListener("message", onMessage);
      scrollContainer?.removeEventListener("scroll", remeasure);
      window.removeEventListener("resize", remeasure);
      visualViewport?.removeEventListener("resize", remeasure);
      visualViewport?.removeEventListener("scroll", remeasure);
      resizeObserver?.disconnect();
    };
  }, [previewBootstrapToken, previewMode, previewOrigin, previewUrl]);
}

function toPreviewTarget(data: PreviewMessageData): CmsPreviewTarget {
  return {
    id: data.id ?? "",
    blockId: data.blockId,
    label: data.label ?? data.id ?? "",
    rect: data.rect ?? { x: 0, y: 0, width: 0, height: 0 },
    tagName: data.tagName,
    text: data.text,
    href: data.href,
    src: data.src,
    style: data.style,
    attributes: data.attributes,
    parentId: data.parentId,
    propertyKey: data.propertyKey,
    arrayIndex: data.arrayIndex,
  };
}
