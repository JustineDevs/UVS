"use client";

import { staffHasPermission } from "@universal-music-store/platform-data";
import Link from "next/link";
import { useSession } from "@/lib/auth-client";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  CatalogMediaPickerItem,
  type CatalogMediaPickerRow,
} from "./CatalogMediaPickerItem";

export type PickedMedia = Pick<CatalogMediaPickerRow, "id" | "public_url">;

export type CatalogAddPlacement = "main" | "gallery";
export type CatalogMediaPickerContext = "product" | "builder";

type Props = {
  open: boolean;
  onClose: () => void;
  addPlacement: CatalogAddPlacement;
  onAddPlacementChange: (_placement: CatalogAddPlacement) => void;
  onPickMany: (_media: PickedMedia[]) => void;
  context?: CatalogMediaPickerContext;
};

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function videoExtOk(name: string): boolean {
  return /\.(mp4|webm|mov|ogg)$/i.test(name);
}

export function CatalogMediaPickerDialog({
  open,
  onClose,
  addPlacement,
  onAddPlacementChange,
  onPickMany,
  context = "product",
}: Props) {
  const { data: session, status: sessionStatus } = useSession();
  const writePermission = "content:write";
  const mediaApiPath = "/api/admin/cms/media";
  const mediaPagePath = "/admin/build";
  const isBuilderContext = context === "builder";
  const canWrite = staffHasPermission(
    session?.user?.permissions ?? [],
    writePermission,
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
    const sp = new URLSearchParams();
    sp.set("limit", "120");
    sp.set("sort", "created_desc");
    if (q.trim()) sp.set("q", q.trim());
    fetch(`${mediaApiPath}?${sp.toString()}`, { signal: controller.signal })
      .then(async (r) => {
        const j = (await r.json()) as { data?: CatalogMediaPickerRow[]; error?: string; canWrite?: boolean };
        if (!r.ok) throw new Error(j.error ?? r.statusText);
        if (controller.signal.aborted) return [];
        setServerCanWrite(Boolean(j.canWrite));
        return j.data ?? [];
      })
      .then((nextRows) => {
        if (!controller.signal.aborted) setRows(nextRows);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : "Load failed");
        }
      })
      .finally(() => {
        if (loadAbortRef.current === controller) setLoading(false);
      });
  }, [mediaApiPath, q]);
  const loadForEffect = useEffectEvent(load);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => loadForEffect(), 200);
    return () => {
      clearTimeout(t);
      loadAbortRef.current?.abort();
    };
  }, [open, q]);

  const toggle = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const addSelected = useCallback(() => {
    const media = rows.reduce<Array<{ id: string; public_url: string }>>((picked, m) => {
      if (selectedIds.has(m.id) && m.public_url.trim()) picked.push({ id: m.id, public_url: m.public_url });
      return picked;
    }, []);
    if (media.length === 0) return;
    onPickMany(media);
    handleClose();
  }, [rows, selectedIds, onPickMany, handleClose]);

  const openEdit = (m: CatalogMediaPickerRow) => {
    setEditingId(m.id);
    setEditDisplayName(m.display_name?.trim() ?? "");
    setEditAlt(typeof m.alt_text === "string" ? m.alt_text : "");
  };

  const saveMeta = async (id: string) => {
    setSavingMeta(true);
    setError(null);
    try {
      const r = await fetch(`${mediaApiPath}/${id}`, {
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
      const j = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Update failed");
      setEditingId(null);
      load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSavingMeta(false);
    }
  };

  const softDelete = async (id: string) => {
    if (
      !confirm(
        "Remove this asset from the library? The storage file stays until purged separately.",
      )
    ) {
      return;
    }
    setError(null);
    try {
      const r = await fetch(`${mediaApiPath}/${id}`, {
        method: "DELETE",
        headers: { "Idempotency-Key": crypto.randomUUID() },
      });
      const j = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Delete failed");
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setEditingId(null);
      load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  };

  const uploadFile = async (file: File) => {
    const mime = file.type || "";
    const name = file.name || "";
    const isImage = mime.startsWith("image/");
    const isVideo =
      mime.startsWith("video/") ||
      ((mime === "" || mime === "application/octet-stream") && videoExtOk(name));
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
      const fd = new FormData();
      fd.append("file", file);
      fd.append("alt", file.name);
      const r = await fetch(mediaApiPath, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: fd,
      });
      const j = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Upload failed");
      load();
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  if (!open) return null;

  const n = selectedIds.size;

  return (
    <dialog
      open
      tabIndex={-1}
      className="fixed inset-0 z-[100] m-0 flex h-dvh w-dvw max-w-none items-center justify-center overflow-y-auto border-0 bg-black/45 p-4 sm:p-6"
      aria-labelledby="catalog-media-picker-title"
      aria-describedby="catalog-media-picker-desc"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close catalog media picker"
        onClick={handleClose}
      />
      <div
        className="relative z-10 flex max-h-[min(90vh,720px)] w-full max-w-3xl flex-col rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-xl"
        role="presentation"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
          <div>
            <h2
              id="catalog-media-picker-title"
              className="text-base font-semibold text-on-surface"
            >
              Catalog media library
            </h2>
            <p
              id="catalog-media-picker-desc"
              className="mt-1 text-xs leading-relaxed text-on-surface-variant"
            >
              {isBuilderContext
                ? "Choose an image or video from the shared catalog library for this page."
                : "Preview images and videos, upload new files, or edit names. Select items to add them to this product."}
            </p>
            <p className="mt-2 text-xs">
              <Link
                href={mediaPagePath}
                className="font-medium text-primary underline"
                onClick={handleClose}
              >
              Open full media library
              </Link>{" "}
              for advanced filters and bulk work.
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg border border-outline-variant/30 px-3 py-1.5 text-sm font-medium text-on-surface-variant hover:bg-surface-container-high"
            onClick={handleClose}
          >
            Close
          </button>
        </div>

        {(canWrite || serverCanWrite) && (sessionStatus === "authenticated" || serverCanWrite) ? (
          <div className="border-b border-outline-variant/20 px-5 py-3">
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept="image/*,video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov"
              disabled={uploading}
              aria-label="Upload file to catalog library"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadFile(f);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              className="rounded-lg border border-outline-variant/30 bg-white px-4 py-2 text-sm font-medium text-on-surface disabled:opacity-50"
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? "Uploading…" : "Upload to library"}
            </button>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              Images up to 25 MB, video up to 100 MB. Stored in the catalog bucket with a stable
              URL.
            </p>
          </div>
        ) : null}

        {!isBuilderContext ? (
          <div
            className="border-b border-outline-variant/20 px-5 py-3"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">
              Add selected to product
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="catalog-add-placement"
                  checked={addPlacement === "main"}
                  onChange={() => onAddPlacementChange("main")}
                />
                <span>Main photos</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="catalog-add-placement"
                  checked={addPlacement === "gallery"}
                  onChange={() => onAddPlacementChange("gallery")}
                />
                <span>Gallery</span>
              </label>
            </div>
          </div>
        ) : null}

        <div className="border-b border-outline-variant/20 px-5 py-3">
          <label htmlFor="catalog-media-search" className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant">
            Search (URL fragment)
          </label>
          <input
            id="catalog-media-search"
            type="search"
            className="mt-2 w-full rounded-lg border border-outline-variant/30 px-3 py-2 text-sm"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by URL"
            autoComplete="off"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {loading ? (
            <p className="text-sm text-on-surface-variant">Loading…</p>
          ) : null}
          {!loading && !error && rows.length === 0 ? (
            <p className="text-sm text-on-surface-variant">
              No files yet. Upload above or open Catalog media.
            </p>
          ) : null}
          <ul className="grid gap-4 sm:grid-cols-2">
            {rows.map((media) => (
              <CatalogMediaPickerItem
                key={media.id}
                media={media}
                checked={selectedIds.has(media.id)}
                canWrite={canWrite || serverCanWrite}
                editing={editingId === media.id}
                saving={savingMeta}
                editDisplayName={editDisplayName}
                editAlt={editAlt}
                onToggle={() => toggle(media.id)}
                onEdit={() => openEdit(media)}
                onSave={() => void saveMeta(media.id)}
                onCancelEdit={() => setEditingId(null)}
                onRemove={() => void softDelete(media.id)}
                onDisplayNameChange={setEditDisplayName}
                onAltChange={setEditAlt}
              />
            ))}
          </ul>
        </div>
        <div className="border-t border-outline-variant/20 px-5 py-4">
          <button
            type="button"
            disabled={n === 0}
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
            onClick={addSelected}
          >
            {isBuilderContext ? "Use selected media" : "Add selected to product"}
            {n > 0 ? ` (${n})` : ""}
          </button>
        </div>
      </div>
    </dialog>
  );
}
