"use client";

import { CatalogMediaPreview } from "./CatalogMediaPreview";

export type CatalogMediaPickerRow = {
  id: string;
  public_url: string;
  display_name: string | null;
  mime_type: string | null;
  alt_text?: string | null;
  byte_size?: number | null;
};

type Props = {
  media: CatalogMediaPickerRow;
  checked: boolean;
  canWrite: boolean;
  editing: boolean;
  saving: boolean;
  editDisplayName: string;
  editAlt: string;
  onToggle: () => void;
  onEdit: () => void;
  onSave: () => void;
  onCancelEdit: () => void;
  onRemove: () => void;
  onDisplayNameChange: (_value: string) => void;
  onAltChange: (_value: string) => void;
};

export function CatalogMediaPickerItem({
  media,
  checked,
  canWrite,
  editing,
  saving,
  editDisplayName,
  editAlt,
  onToggle,
  onEdit,
  onSave,
  onCancelEdit,
  onRemove,
  onDisplayNameChange,
  onAltChange,
}: Props) {
  const title = media.display_name?.trim() || "Untitled file";

  return (
    <li className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-high/80">
      <div className="relative aspect-[4/3] w-full bg-surface-container-highest">
        <CatalogMediaPreview
          publicUrl={media.public_url}
          mimeType={media.mime_type}
          className="h-full w-full object-cover"
          fallbackLabel={title}
        />
        <label className="absolute left-2 top-2 flex cursor-pointer items-center gap-1.5 rounded-md bg-black/55 px-2 py-1 text-xs text-white">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 rounded border-white/80"
            checked={checked}
            onChange={onToggle}
          />
          Select
        </label>
      </div>
      <div className="space-y-2 p-3 text-sm">
        <p className="line-clamp-2 font-medium text-on-surface" title={title}>
          {title}
        </p>
        {media.mime_type ? (
          <p className="text-[11px] text-on-surface-variant">{media.mime_type}</p>
        ) : null}
        {media.byte_size != null ? (
          <p className="text-[11px] text-on-surface-variant">
            {(media.byte_size / 1024).toFixed(1)} KB
          </p>
        ) : null}
        {canWrite ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {editing ? (
              <>
                <label className="block w-full text-[11px] text-on-surface-variant">
                  Display name
                  <input
                    className="mt-1 w-full rounded border border-outline-variant/30 px-2 py-1 text-sm text-on-surface"
                    value={editDisplayName}
                    onChange={(event) => onDisplayNameChange(event.target.value)}
                    maxLength={200}
                  />
                </label>
                <label className="block w-full text-[11px] text-on-surface-variant">
                  Alt text
                  <input
                    className="mt-1 w-full rounded border border-outline-variant/30 px-2 py-1 text-sm text-on-surface"
                    value={editAlt}
                    onChange={(event) => onAltChange(event.target.value)}
                    maxLength={500}
                  />
                </label>
                <button
                  type="button"
                  disabled={saving}
                  className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                  onClick={onSave}
                >
                  {saving ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  className="rounded-md border border-outline-variant/30 px-3 py-1 text-xs"
                  onClick={onCancelEdit}
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="rounded-md border border-outline-variant/30 px-3 py-1 text-xs"
                  onClick={onEdit}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="rounded-md border border-red-300 px-3 py-1 text-xs text-red-800"
                  onClick={onRemove}
                >
                  Remove
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </li>
  );
}
