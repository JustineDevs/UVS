"use client";

import { staffHasPermission } from "@universal-music-store/platform-data";
import { useSession } from "@/lib/auth-client";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { CatalogMediaPickerRow } from "./CatalogMediaPickerItem";

export type PickedMedia = Pick<CatalogMediaPickerRow, "id" | "public_url">;
export type CatalogAddPlacement = "main" | "gallery";
export type CatalogMediaPickerContext = "product" | "builder";

const MEDIA_API_PATH = "/api/admin/cms/media";
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function videoExtOk(name: string): boolean {
  return /\.(mp4|webm|mov|ogg)$/i.test(name);
}

export function useCatalogMediaPicker({
  open,
  onClose,
  onPickMany,
}: {
  open: boolean;
  onClose: () => void;
  onPickMany: (_media: PickedMedia[]) => void;
}) {
  const { data: session, status: sessionStatus } = useSession();
  const canWrite = staffHasPermission(
    session?.user?.permissions ?? [],
    "content:write",
  );
  const [rows, setRows] = useState<CatalogMediaPickerRow[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [serverCanWrite, setServerCanWrite] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editAlt, setEditAlt] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadAbortRef = useRef<AbortController | null>(null);

  const handleClose = useCallback(() => {
    loadAbortRef.current?.abort();
    setQ("");
    setRows([]);
    setError(null);
    setSelectedIds(new Set());
    setEditingId(null);
    onClose();
  }, [onClose]);

  const load = useCallback(() => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    setLoading(true);
    setError(null);
    const sp = new URLSearchParams({ limit: "120", sort: "created_desc" });
    if (q.trim()) sp.set("q", q.trim());
    fetch(`${MEDIA_API_PATH}?${sp.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        const json = (await response.json()) as {
          data?: CatalogMediaPickerRow[];
          error?: string;
          canWrite?: boolean;
        };
        if (!response.ok) throw new Error(json.error ?? response.statusText);
        if (controller.signal.aborted) return [];
        setServerCanWrite(Boolean(json.canWrite));
        return json.data ?? [];
      })
      .then((nextRows) => {
        if (!controller.signal.aborted) setRows(nextRows);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "Load failed");
        }
      })
      .finally(() => {
        if (loadAbortRef.current === controller) setLoading(false);
      });
  }, [q]);
  const loadForEffect = useEffectEvent(load);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => loadForEffect(), 200);
    return () => {
      clearTimeout(timer);
      loadAbortRef.current?.abort();
    };
  }, [open, q]);

  const toggle = useCallback((id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const addSelected = useCallback(() => {
    const media = rows.reduce<PickedMedia[]>((picked, media) => {
      if (selectedIds.has(media.id) && media.public_url.trim()) {
        picked.push({ id: media.id, public_url: media.public_url });
      }
      return picked;
    }, []);
    if (media.length === 0) return;
    onPickMany(media);
    handleClose();
  }, [handleClose, onPickMany, rows, selectedIds]);

  const openEdit = useCallback((media: CatalogMediaPickerRow) => {
    setEditingId(media.id);
    setEditDisplayName(media.display_name?.trim() ?? "");
    setEditAlt(typeof media.alt_text === "string" ? media.alt_text : "");
  }, []);

  const saveMeta = useCallback(async (id: string) => {
    setSavingMeta(true);
    setError(null);
    try {
      const response = await fetch(`${MEDIA_API_PATH}/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          display_name: editDisplayName.trim() || null,
          alt_text: editAlt.trim() || null,
        }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(json.error ?? "Update failed");
      setEditingId(null);
      load();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Update failed");
    } finally {
      setSavingMeta(false);
    }
  }, [editAlt, editDisplayName, load]);

  const softDelete = useCallback(async (id: string) => {
    if (!confirm("Remove this asset from the library? The storage file stays until purged separately.")) return;
    setError(null);
    try {
      const response = await fetch(`${MEDIA_API_PATH}/${id}`, {
        method: "DELETE",
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(json.error ?? "Delete failed");
      setSelectedIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
      setEditingId(null);
      load();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Delete failed");
    }
  }, [load]);

  const uploadFile = useCallback(async (file: File) => {
    const mime = file.type || "";
    const isImage = mime.startsWith("image/");
    const isVideo =
      mime.startsWith("video/") ||
      ((mime === "" || mime === "application/octet-stream") && videoExtOk(file.name || ""));
    if (!isImage && !isVideo) {
      setError("Only image or video files can be uploaded here.");
      return;
    }
    const max = isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (file.size > max) {
      setError(`File exceeds ${Math.round(max / (1024 * 1024))} MB.`);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("alt", file.name);
      const response = await fetch(MEDIA_API_PATH, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: formData,
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(json.error ?? "Upload failed");
      load();
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }, [load]);

  return {
    canWrite,
    sessionStatus,
    rows,
    q,
    setQ,
    loading,
    error,
    selectedIds,
    uploading,
    serverCanWrite,
    editingId,
    editDisplayName,
    editAlt,
    savingMeta,
    fileInputRef,
    handleClose,
    toggle,
    addSelected,
    openEdit,
    saveMeta,
    softDelete,
    uploadFile,
    setEditingId,
    setEditDisplayName,
    setEditAlt,
  };
}
