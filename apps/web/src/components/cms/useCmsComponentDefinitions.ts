"use client";

import { useEffect, useRef, useState } from "react";
import type { CmsComponentDefinition } from "@universal-music-store/platform-data";
import {
  canonicalCmsBlockDefinition,
  listCmsComponentDefinitions,
} from "@universal-music-store/platform-data";
import { readResponseJson } from "@/lib/read-response-json";

type CmsComponentRegistryPayload = {
  data?: CmsComponentDefinition[];
  meta?: {
    records?: Array<{ id: string; version: number; status?: string }>;
  };
};

type UseCmsComponentDefinitionsResult = {
  componentDefinitions: CmsComponentDefinition[];
  setComponentDefinitions: React.Dispatch<React.SetStateAction<CmsComponentDefinition[]>>;
  componentStatuses: Record<string, string>;
  setComponentStatuses: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  componentVersionsRef: React.MutableRefObject<Record<string, number>>;
};

/** Loads the CMS component registry while preserving the local registry fallback. */
export function useCmsComponentDefinitions(): UseCmsComponentDefinitionsResult {
  const [componentDefinitions, setComponentDefinitions] = useState<
    CmsComponentDefinition[]
  >(() => listCmsComponentDefinitions());
  const [componentStatuses, setComponentStatuses] = useState<
    Record<string, string>
  >({});
  const componentVersionsRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/admin/cms/components", {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const payload = await readResponseJson<CmsComponentRegistryPayload | null>(
          response,
          null,
        );
        if (!payload?.data?.length) return;
        const storedById = new Map(
          payload.data.map((definition) => [definition.id, definition]),
        );
        const localDefinitions = listCmsComponentDefinitions();
        const mergedDefinitions = [
          ...localDefinitions.map((definition) =>
            canonicalCmsBlockDefinition(storedById.get(definition.id) ?? definition),
          ),
          ...payload.data
            .filter(
              (definition) =>
                !localDefinitions.some((local) => local.id === definition.id),
            )
            .map(canonicalCmsBlockDefinition),
        ];
        setComponentDefinitions(mergedDefinitions);
        componentVersionsRef.current = Object.fromEntries(
          (payload.meta?.records ?? []).map((record) => [record.id, record.version]),
        );
        setComponentStatuses(
          Object.fromEntries(
            (payload.meta?.records ?? []).map((record) => [
              record.id,
              record.status ?? "draft",
            ]),
          ),
        );
      } catch {
        // The editor can continue with the local component registry when the CMS API is unavailable.
      }
    })();
    return () => controller.abort();
  }, []);

  return {
    componentDefinitions,
    setComponentDefinitions,
    componentStatuses,
    setComponentStatuses,
    componentVersionsRef,
  };
}
