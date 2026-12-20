"use client";

import { createPortal } from "react-dom";
import { Button } from "@universal-music-store/ui";

export type CmsPageTemplateOption = {
  id: string;
  title: string;
  slug: string;
};

type Props = {
  open: boolean;
  title: string;
  slug: string;
  templateId: string;
  templates: CmsPageTemplateOption[];
  onTitleChange: (_value: string) => void;
  onSlugChange: (_value: string) => void;
  onTemplateChange: (_value: string) => void;
  onClose: () => void;
  onCreate: () => void;
};

export function CmsNewPageDialog({
  open,
  title,
  slug,
  templateId,
  templates,
  onTitleChange,
  onSlugChange,
  onTemplateChange,
  onClose,
  onCreate,
}: Props) {
  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <dialog
      open
      aria-labelledby="new-page-dialog-title"
      className="pointer-events-auto fixed inset-0 z-[100] m-0 grid h-dvh w-dvw max-w-none place-items-center overflow-y-auto border-0 bg-slate-950/35 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="new-page-dialog-title" className="text-sm font-semibold text-slate-900">
              New page
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Create a page from a blank template or an existing page.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs text-slate-500 hover:text-slate-900"
            onClick={onClose}
          >
            Close
          </Button>
        </div>
        <div className="mt-5 space-y-3">
          <label className="block text-xs text-slate-600">
            Page title
            <input
              autoFocus
              value={title}
              onChange={(event) => onTitleChange(event.target.value)}
              className="mt-1 h-9 w-full rounded border border-slate-200 px-2 text-sm text-slate-800"
            />
          </label>
          <label className="block text-xs text-slate-600">
            URL slug
            <input
              value={slug}
              onChange={(event) => onSlugChange(event.target.value)}
              className="mt-1 h-9 w-full rounded border border-slate-200 px-2 text-sm text-slate-800"
            />
          </label>
          <label className="block text-xs text-slate-600">
            Start from template
            <select
              value={templateId}
              onChange={(event) => onTemplateChange(event.target.value)}
              className="mt-1 h-9 w-full rounded border border-slate-200 bg-white px-2 text-sm text-slate-800"
            >
              <option value="">Blank page</option>
              {templates.map((page) => (
                <option key={page.id} value={page.id}>
                  {page.title || page.slug}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs text-slate-600"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="button" size="sm" className="text-xs font-semibold" onClick={onCreate}>
            Create page
          </Button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
