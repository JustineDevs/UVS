"use client";

import type { Dispatch, SetStateAction } from "react";
import type { CmsPageRow } from "./useCmsPageRows";

export function CmsPageSettingsPanel({
  editing,
  setEditing,
  canWrite,
  previewUrl,
  blocksJson,
  setBlocksJson,
  showBlocksAdvancedJson,
  setShowBlocksAdvancedJson,
  jsonLdText,
  setJsonLdText,
  slugWhenOpened,
  redirectMessage,
  saveError,
  onCreateSlugRedirect,
  onRemove,
  onClose,
}: {
  editing: CmsPageRow;
  setEditing: Dispatch<SetStateAction<CmsPageRow | null>>;
  canWrite: boolean;
  previewUrl: string;
  blocksJson: string;
  setBlocksJson: Dispatch<SetStateAction<string>>;
  showBlocksAdvancedJson: boolean;
  setShowBlocksAdvancedJson: Dispatch<SetStateAction<boolean>>;
  jsonLdText: string;
  setJsonLdText: Dispatch<SetStateAction<string>>;
  slugWhenOpened: string | null;
  redirectMessage: string | null;
  saveError: string | null;
  onCreateSlugRedirect: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const update = (next: Partial<CmsPageRow>) =>
    setEditing((current) => (current ? { ...current, ...next } : current));

  return (
    <div className="space-y-4 text-xs">
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Page identity</p>
        <label className="block text-slate-500">
          Slug
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.slug}
            onChange={(event) => update({ slug: event.target.value })}
          />
        </label>
        <label className="mt-3 block text-slate-500">
          Title
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.title}
            onChange={(event) => update({ title: event.target.value })}
          />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="block text-slate-500">
            Locale
            <select
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.locale}
              onChange={(event) => update({ locale: event.target.value })}
            >
              <option value="en">en</option>
              <option value="fil">fil</option>
            </select>
          </label>
          <label className="block text-slate-500">
            Type
            <select
              className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
              value={editing.page_type}
              onChange={(event) => update({ page_type: event.target.value })}
            >
              <option value="static">static</option>
              <option value="landing">landing</option>
              <option value="legal">legal</option>
            </select>
          </label>
        </div>
      </div>
      <label className="block text-slate-500">
        Body HTML
        <textarea
          className="mt-1 min-h-28 w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700"
          value={editing.body}
          onChange={(event) => update({ body: event.target.value })}
        />
      </label>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Navigation</p>
        <label className="block text-slate-500">
          Parent slug
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.parent_slug ?? ""}
            onChange={(event) => update({ parent_slug: event.target.value || null })}
          />
        </label>
        <label className="mt-3 block text-slate-500">
          Breadcrumb label
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.breadcrumb_label ?? ""}
            onChange={(event) => update({ breadcrumb_label: event.target.value || null })}
          />
        </label>
      </div>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Publishing</p>
        <label className="block text-slate-500">
          Status
          <select
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.status}
            onChange={(event) => update({ status: event.target.value })}
          >
            <option value="draft">draft</option>
            <option value="published">published</option>
            <option value="scheduled">scheduled</option>
          </select>
        </label>
        <label className="mt-3 block text-slate-500">
          Preview token
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-700"
            value={editing.preview_token ?? ""}
            onChange={(event) => update({ preview_token: event.target.value.replace(/[^A-Za-z0-9._~-]/g, "") || null })}
          />
        </label>
        <label className="mt-3 block text-slate-500">
          Scheduled publish date
          <input
            type="datetime-local"
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.scheduled_publish_at ? editing.scheduled_publish_at.slice(0, 16) : ""}
            disabled={editing.status !== "scheduled"}
            onChange={(event) => update({ scheduled_publish_at: event.target.value ? new Date(event.target.value).toISOString() : null })}
          />
          <span className="mt-1 block text-[10px] text-slate-400">Required when status is scheduled.</span>
        </label>
        <a className="mt-3 inline-flex text-xs text-primary underline" href={previewUrl} target="_blank" rel="noreferrer">
          Open storefront preview
        </a>
      </div>
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">SEO</p>
        <label className="block text-slate-500">
          Meta title
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.meta_title ?? ""}
            onChange={(event) => update({ meta_title: event.target.value || null })}
          />
        </label>
        <label className="mt-3 block text-slate-500">
          Meta description
          <textarea
            className="mt-1 min-h-20 w-full rounded border border-slate-200 bg-white p-2 text-xs text-slate-700"
            value={editing.meta_description ?? ""}
            onChange={(event) => update({ meta_description: event.target.value || null })}
          />
        </label>
        <label className="mt-3 block text-slate-500">
          Canonical URL
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.canonical_url ?? ""}
            onChange={(event) => update({ canonical_url: event.target.value || null })}
          />
        </label>
        <label className="mt-3 block text-slate-500">
          OG image URL
          <input
            className="mt-1 h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
            value={editing.og_image_url ?? ""}
            onChange={(event) => update({ og_image_url: event.target.value || null })}
          />
        </label>
        <label className="mt-3 block text-slate-500">
          JSON-LD
          <textarea
            className="mt-1 min-h-20 w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700"
            value={jsonLdText}
            onChange={(event) => setJsonLdText(event.target.value)}
          />
        </label>
      </div>
      <div>
        <button type="button" className="text-[11px] text-slate-500 underline" onClick={() => setShowBlocksAdvancedJson((value) => !value)}>
          {showBlocksAdvancedJson ? "Hide" : "Show"} advanced blocks JSON
        </button>
        {showBlocksAdvancedJson ? (
          <textarea
            aria-label="Advanced blocks JSON"
            className="mt-2 min-h-40 w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-700"
            value={blocksJson}
            onChange={(event) => setBlocksJson(event.target.value)}
          />
        ) : null}
      </div>
      {slugWhenOpened && slugWhenOpened !== editing.slug ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
          <p>Slug changed from {slugWhenOpened}</p>
          <button type="button" className="mt-2 underline" onClick={onCreateSlugRedirect}>Create 301 redirect</button>
          {redirectMessage ? <p className="mt-2 text-slate-600">{redirectMessage}</p> : null}
        </div>
      ) : null}
      {saveError ? <p className="rounded border border-red-200 bg-red-50 p-3 text-[11px] text-red-700" role="alert">{saveError}</p> : null}
      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        <button type="button" className="h-8 rounded bg-red-50 px-3 text-xs text-red-700 hover:bg-red-100" disabled={!canWrite || !editing.id} onClick={onRemove}>Delete page</button>
        <button type="button" className="h-8 rounded border border-slate-200 px-3 text-xs text-slate-600 hover:bg-slate-50" onClick={onClose}>Close editor</button>
      </div>
    </div>
  );
}
