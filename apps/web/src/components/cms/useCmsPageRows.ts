"use client";

import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { readResponseJson } from "@/lib/read-response-json";

export type CmsPageRow = {
  id: string;
  slug: string;
  locale: string;
  page_type: string;
  title: string;
  body: string;
  blocks: unknown;
  tree?: unknown;
  status: string;
  published_at: string | null;
  scheduled_publish_at: string | null;
  preview_token: string | null;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  og_image_url: string | null;
  json_ld: unknown | null;
  parent_slug: string | null;
  breadcrumb_label: string | null;
  version?: number;
};

type CmsPageRowsResult = {
  rows: CmsPageRow[];
  setRows: Dispatch<SetStateAction<CmsPageRow[]>>;
  loadingRows: boolean;
  loadError: string | null;
  setLoadError: Dispatch<SetStateAction<string | null>>;
  load: (_signal?: AbortSignal) => void;
};

export function useCmsPageRows(): CmsPageRowsResult {
  const [rows, setRows] = useState<CmsPageRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback((signal?: AbortSignal) => {
    setLoadingRows(true);
    setLoadError(null);
    void fetch("/api/admin/cms/pages", { signal, cache: "no-store" })
      .then(async (response) => {
        const json = await readResponseJson<{
          data?: CmsPageRow[];
          error?: string;
        }>(response, {});
        if (!response.ok) throw new Error(json.error ?? response.statusText);
        setRows(json.data ?? []);
      })
      .catch((error: unknown) => {
        if (!signal?.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "Unable to load content",
          );
        }
      })
      .finally(() => {
        if (!signal?.aborted) setLoadingRows(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return { rows, setRows, loadingRows, loadError, setLoadError, load };
}
