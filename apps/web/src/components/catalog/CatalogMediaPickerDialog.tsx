"use client";

import Link from "next/link";
import { CatalogMediaPickerItem } from "./CatalogMediaPickerItem";
import {
  useCatalogMediaPicker,
  type CatalogAddPlacement,
  type CatalogMediaPickerContext,
  type PickedMedia,
} from "./useCatalogMediaPicker";

export type { CatalogAddPlacement, CatalogMediaPickerContext, PickedMedia } from "./useCatalogMediaPicker";

type Props = {
  open: boolean;
  onClose: () => void;
  addPlacement: CatalogAddPlacement;
  onAddPlacementChange: (_placement: CatalogAddPlacement) => void;
  onPickMany: (_media: PickedMedia[]) => void;
  context?: CatalogMediaPickerContext;
};

export function CatalogMediaPickerDialog({
  open,
  onClose,
  addPlacement,
  onAddPlacementChange,
  onPickMany,
  context = "product",
}: Props) {
  const isBuilderContext = context === "builder";
  const picker = useCatalogMediaPicker({ open, onClose, onPickMany });

  if (!open) return null;

  const {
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
  } = picker;
  const n = selectedIds.size;
  const canUpload =
    (canWrite || serverCanWrite) &&
    (sessionStatus === "authenticated" || serverCanWrite);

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
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
          <div>
            <h2 id="catalog-media-picker-title" className="text-base font-semibold text-on-surface">
              Catalog media library
            </h2>
            <p id="catalog-media-picker-desc" className="mt-1 text-xs leading-relaxed text-on-surface-variant">
              {isBuilderContext
                ? "Choose an image or video from the shared catalog library for this page."
                : "Preview images and videos, upload new files, or edit names. Select items to add them to this product."}
            </p>
            <p className="mt-2 text-xs">
              <Link href="/admin/build" className="font-medium text-primary underline" onClick={handleClose}>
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

        {canUpload ? (
          <div className="border-b border-outline-variant/20 px-5 py-3">
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept="image/*,video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov"
              disabled={uploading}
              aria-label="Upload file to catalog library"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadFile(file);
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
              Images and videos up to 25 MB. Stored in the catalog bucket with a stable URL.
            </p>
          </div>
        ) : null}

        {!isBuilderContext ? (
          <div className="border-b border-outline-variant/20 px-5 py-3">
            <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">
              Add selected to product
            </p>
            <div className="mt-2 flex flex-wrap gap-4 text-sm">
              {(["main", "gallery"] as const).map((placement) => (
                <label key={placement} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="catalog-add-placement"
                    checked={addPlacement === placement}
                    onChange={() => onAddPlacementChange(placement)}
                  />
                  <span>{placement === "main" ? "Main photos" : "Gallery"}</span>
                </label>
              ))}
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
            onChange={(event) => setQ(event.target.value)}
            placeholder="Filter by URL"
            autoComplete="off"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
          {loading ? <p className="text-sm text-on-surface-variant">Loading…</p> : null}
          {!loading && !error && rows.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No files yet. Upload above or open Catalog media.</p>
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
