"use client";

import { useEffect, useState } from "react";
import type { CmsMutation } from "@/lib/cms-tree-commands";
import { readResponseJson } from "@/lib/read-response-json";

export type CmsRevisionRow = {
  id: string;
  revision: number;
  sequence: number;
  mutation: CmsMutation;
  created_at: string;
};

export function useCmsRevisions(
  currentPageId: string | undefined,
  open: boolean,
): { rows: CmsRevisionRow[]; loading: boolean } {
  const [rows, setRows] = useState<CmsRevisionRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !currentPageId) return;
    const controller = new AbortController();
    setLoading(true);

    void fetch(
      `/api/admin/cms/pages/${encodeURIComponent(currentPageId)}/mutations`,
      { signal: controller.signal },
    )
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load revisions");
        return readResponseJson<{ data?: CmsRevisionRow[] } | null>(
          response,
          null,
        );
      })
      .then((payload) => {
        if (!controller.signal.aborted) setRows(payload?.data ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRows([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [currentPageId, open]);

  return { rows, loading };
}
