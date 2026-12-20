"use client";

import { useEffect, useState } from "react";
import type { CmsPageBlockPresetRow } from "@universal-music-store/platform-data";
import { readResponseJson } from "@/lib/read-response-json";

type CmsBlockPresetsPayload = {
  data?: CmsPageBlockPresetRow[];
};

/** Loads reusable CMS block presets without making the editor depend on the API. */
export function useCmsBlockPresets(): CmsPageBlockPresetRow[] {
  const [presets, setPresets] = useState<CmsPageBlockPresetRow[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/admin/cms/block-presets", {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const payload = await readResponseJson<CmsBlockPresetsPayload | null>(
          response,
          null,
        );
        if (payload) setPresets(payload.data ?? []);
      } catch {
        // Presets are an enhancement; an unavailable endpoint must not block the editor.
      }
    })();
    return () => controller.abort();
  }, []);

  return presets;
}
