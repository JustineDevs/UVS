"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type {
  CmsBlock,
  CmsComponentDefinition,
} from "@universal-music-store/platform-data";
import { canonicalCmsBlockDefinition } from "@universal-music-store/platform-data";
import {
  cmsComponentCanvasMutationSchema,
  cmsComponentDefinitionSchema,
} from "@/lib/cms-component-contract";
import { UvsCmsClient } from "@/lib/visual-editor/cms-rest-client";
import {
  componentCanvasDocument,
  createComponentCanvasPreviewBlock,
} from "./cms-page-builder-preview";
import { resolvedComponentProps } from "./cms-component-props";

type UseCmsCanvasDefinitionOptions = {
  componentCanvasId: string | null;
  componentDefinitions: CmsComponentDefinition[];
  setComponentDefinitions: Dispatch<SetStateAction<CmsComponentDefinition[]>>;
  setComponentStatuses: Dispatch<SetStateAction<Record<string, string>>>;
  componentVersionsRef: MutableRefObject<Record<string, number>>;
  addInstanceToSlotRef: MutableRefObject<
    ((_slot: string, _componentId: string) => void) | null
  >;
  setMessage: Dispatch<SetStateAction<string | null>>;
};

type UseCmsCanvasDefinitionResult = {
  canvasVisualRef: MutableRefObject<HTMLIFrameElement | null>;
  canvasDraft: string;
  setCanvasDraft: Dispatch<SetStateAction<string>>;
  canvasVariantId: string | null;
  setCanvasVariantId: Dispatch<SetStateAction<string | null>>;
  canvasSavePending: boolean;
  canvasDefinition: CmsComponentDefinition | undefined;
  canvasDraftDefinition: CmsComponentDefinition | null;
  canvasVisualBlock: CmsBlock | null;
  canvasVisualDocument: string;
  canvasVariantPreviewDocuments: Map<string, string>;
  updateCanvasVisualProp: (..._args: [string, string]) => void;
  saveCanvasDefinition: () => Promise<void>;
  publishCanvasDefinition: () => Promise<void>;
};

/** Owns the reusable component definition editor and its isolated visual canvas. */
export function useCmsCanvasDefinition({
  componentCanvasId,
  componentDefinitions,
  setComponentDefinitions,
  setComponentStatuses,
  componentVersionsRef,
  addInstanceToSlotRef,
  setMessage,
}: UseCmsCanvasDefinitionOptions): UseCmsCanvasDefinitionResult {
  const [canvasDraft, setCanvasDraft] = useState("");
  const [canvasVariantId, setCanvasVariantId] = useState<string | null>(null);
  const [canvasSavePending, setCanvasSavePending] = useState(false);
  const canvasVisualRef = useRef<HTMLIFrameElement>(null);
  const canvasDefinition = useMemo(
    () =>
      componentCanvasId
        ? componentDefinitions.find((item) => item.id === componentCanvasId)
        : undefined,
    [componentCanvasId, componentDefinitions],
  );

  useEffect(() => {
    setCanvasDraft(
      canvasDefinition ? JSON.stringify(canvasDefinition, null, 2) : "",
    );
    setCanvasVariantId(
      canvasDefinition?.defaultVariantId ??
        canvasDefinition?.variants[0]?.id ??
        null,
    );
  }, [canvasDefinition]);

  const canvasDraftDefinition = useMemo<CmsComponentDefinition | null>(() => {
    try {
      const parsed = JSON.parse(canvasDraft) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as CmsComponentDefinition)
        : (canvasDefinition ?? null);
    } catch {
      return canvasDefinition ?? null;
    }
  }, [canvasDefinition, canvasDraft]);
  const canvasVisualBlock = useMemo<CmsBlock | null>(() => {
    if (!canvasDraftDefinition) return null;
    const variantId =
      canvasVariantId ??
      canvasDraftDefinition.defaultVariantId ??
      canvasDraftDefinition.variants[0]?.id ??
      "default";
    return {
      id: `canvas-${canvasDraftDefinition.id}-${variantId}`,
      type: canvasDraftDefinition.id.replaceAll("-", "_"),
      componentId: canvasDraftDefinition.id,
      variantId,
      props: resolvedComponentProps(canvasDraftDefinition, variantId, {}),
      slots: Object.fromEntries(
        canvasDraftDefinition.slots.map((slot) => [slot.name, []]),
      ),
    };
  }, [canvasDraftDefinition, canvasVariantId]);
  const canvasVisualDocument = useMemo(
    () =>
      canvasVisualBlock
        ? componentCanvasDocument(
            canvasVisualBlock,
            canvasDraftDefinition ?? undefined,
          )
        : "",
    [canvasDraftDefinition, canvasVisualBlock],
  );
  const canvasVariantPreviewDocuments = useMemo(() => {
    if (!canvasDefinition) return new Map<string, string>();
    return new Map(
      canvasDefinition.variants.map((variant) => [
        variant.id,
        componentCanvasDocument(
          createComponentCanvasPreviewBlock(canvasDefinition, variant.id),
          canvasDefinition,
        ),
      ]),
    );
  }, [canvasDefinition]);

  const updateCanvasVisualProp = (key: string, value: string) => {
    if (!canvasDefinition || !canvasVisualBlock) return;
    let raw: unknown;
    try {
      raw = JSON.parse(canvasDraft);
    } catch {
      return;
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
    const definition = raw as CmsComponentDefinition;
    const variantId =
      canvasVisualBlock.variantId ??
      definition.defaultVariantId ??
      definition.variants[0]?.id;
    const variant = definition.variants.find((item) => item.id === variantId);
    if (!variant || !definition.props.some((item) => item.key === key)) return;
    variant.props = { ...(variant.props ?? {}), [key]: value };
    setCanvasDraft(JSON.stringify(definition, null, 2));
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frame = canvasVisualRef.current?.contentWindow;
      if (
        !frame ||
        event.source !== frame ||
        (event.origin !== window.location.origin && event.origin !== "null")
      )
        return;
      const message = cmsComponentCanvasMutationSchema.safeParse(event.data);
      if (!message.success) return;
      if ("event" in message.data && message.data.event === "slot-drop") {
        addInstanceToSlotRef.current?.(
          message.data.slot,
          message.data.componentId,
        );
        return;
      }
      if ("property" in message.data)
        updateCanvasVisualProp(message.data.property, message.data.value);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [addInstanceToSlotRef, canvasDraft, canvasDefinition, canvasVisualBlock]);

  const saveCanvasDefinition = async () => {
    let raw: unknown;
    try {
      raw = JSON.parse(canvasDraft);
    } catch {
      setMessage("Component definition must be valid JSON.");
      return;
    }
    const parsed = cmsComponentDefinitionSchema.safeParse(raw);
    if (!parsed.success) {
      setMessage(
        "Component definition is invalid. Check required fields and variants.",
      );
      return;
    }
    setCanvasSavePending(true);
    try {
      const payload = await new UvsCmsClient(
        fetch,
        window.location.origin,
      ).saveComponentDefinition(
        parsed.data,
        componentVersionsRef.current[parsed.data.id],
        `cms-component-${parsed.data.id}-${Date.now()}`,
      );
      const saved = cmsComponentDefinitionSchema.parse(
        payload.definition,
      ) as CmsComponentDefinition;
      setComponentDefinitions((current) =>
        current.some((item) => item.id === saved.id)
          ? current.map((item) =>
              item.id === saved.id ? canonicalCmsBlockDefinition(saved) : item,
            )
          : [...current, canonicalCmsBlockDefinition(saved)],
      );
      componentVersionsRef.current = {
        ...componentVersionsRef.current,
        [saved.id]:
          payload.version ?? (componentVersionsRef.current[saved.id] ?? 0) + 1,
      };
      setCanvasDraft(JSON.stringify(saved, null, 2));
      setMessage("Main component saved.");
    } finally {
      setCanvasSavePending(false);
    }
  };

  const publishCanvasDefinition = async () => {
    if (!canvasDefinition) return;
    const version = componentVersionsRef.current[canvasDefinition.id];
    if (!version) {
      setMessage("Save the definition before publishing it.");
      return;
    }
    setCanvasSavePending(true);
    try {
      const payload = await new UvsCmsClient(
        fetch,
        window.location.origin,
      ).publishComponent(
        canvasDefinition.id,
        version,
        `cms-component-publish-${canvasDefinition.id}-${Date.now()}`,
      );
      const data =
        payload && typeof payload === "object"
          ? (payload as { definition?: unknown; version?: number })
          : {};
      const published = data.definition
        ? (cmsComponentDefinitionSchema.parse(
            data.definition,
          ) as CmsComponentDefinition)
        : canvasDefinition;
      setComponentDefinitions((current) =>
        current.map((item) =>
          item.id === published.id
            ? canonicalCmsBlockDefinition(published)
            : item,
        ),
      );
      componentVersionsRef.current = {
        ...componentVersionsRef.current,
        [published.id]: data.version ?? version,
      };
      setComponentStatuses((current) => ({
        ...current,
        [published.id]: "published",
      }));
      setCanvasDraft(JSON.stringify(published, null, 2));
      setMessage("Component definition published.");
    } finally {
      setCanvasSavePending(false);
    }
  };

  return {
    canvasVisualRef,
    canvasDraft,
    setCanvasDraft,
    canvasVariantId,
    setCanvasVariantId,
    canvasSavePending,
    canvasDefinition,
    canvasDraftDefinition,
    canvasVisualBlock,
    canvasVisualDocument,
    canvasVariantPreviewDocuments,
    updateCanvasVisualProp,
    saveCanvasDefinition,
    publishCanvasDefinition,
  };
}
