"use client";

import { Eye, Maximize2, Rocket, Save, Smartphone, SunMoon, ZoomIn, ZoomOut } from "lucide-react";
import type { ReactNode } from "react";
import { sanitizeTrustedPublicUrl } from "@/lib/platform";
import { CMS_CANVAS_DEVICES, type CanvasDevice } from "./cms-page-builder-palette";

export function CmsBuilderViewportControls({
  device,
  onDeviceChange,
  breakpointsOpen,
  onToggleBreakpoints,
  zoom,
  onZoomChange,
  onToggleFullscreen,
  styleTheme,
  onToggleTheme,
  toolbarActions,
  onSave,
  previewUrl,
  onPublish,
  disabled,
  codeOpen,
  onToggleCode,
}: {
  device: CanvasDevice;
  onDeviceChange: (_device: CanvasDevice) => void;
  breakpointsOpen: boolean;
  onToggleBreakpoints: () => void;
  zoom: number;
  onZoomChange: (_zoom: number) => void;
  onToggleFullscreen: () => void;
  styleTheme: "light" | "dark" | null;
  onToggleTheme: () => void;
  toolbarActions?: ReactNode;
  onSave?: () => void;
  previewUrl?: string;
  onPublish?: () => void;
  disabled: boolean;
  codeOpen: boolean;
  onToggleCode: () => void;
}) {
  return (
    <div className="ml-auto flex items-center gap-1 border-l border-slate-200 pl-2 max-sm:ml-0 max-sm:w-full max-sm:flex-wrap max-sm:justify-end max-sm:border-l-0 max-sm:pl-0">
      <div className="relative">
        <button
          type="button"
          className={`grid size-8 place-items-center rounded hover:bg-slate-100 ${breakpointsOpen || device ? "bg-slate-100 text-slate-900" : ""}`}
          onClick={onToggleBreakpoints}
          aria-expanded={breakpointsOpen}
          aria-label="Breakpoints"
          title="Breakpoints"
        >
          <Smartphone className="size-3.5" />
        </button>
        {breakpointsOpen ? (
          <div className="absolute right-0 top-9 z-50 w-44 rounded border border-slate-200 bg-white p-1 shadow-xl">
            {CMS_CANVAS_DEVICES.map(([name, label, width, height, Icon]) => (
              <button
                key={name}
                type="button"
                onClick={() => onDeviceChange(name)}
                className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] hover:bg-slate-100 ${device === name ? "bg-slate-100 text-slate-900" : "text-slate-600"}`}
                aria-label={`Preview at ${label}`}
                title={`${label} · ${width} × ${height}`}
              >
                <Icon className="size-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <span className="mx-1 h-5 w-px bg-slate-200" />
      <button
        type="button"
        className="grid size-8 place-items-center rounded hover:bg-slate-100"
        onClick={() => onZoomChange(Math.max(10, zoom - 10))}
        aria-label="Zoom out"
        title="Zoom out"
      >
        <ZoomOut className="size-3.5" />
      </button>
      <span className="w-9 text-center text-[10px] tabular-nums">{zoom}%</span>
      <button
        type="button"
        className="grid size-8 place-items-center rounded hover:bg-slate-100"
        onClick={() => onZoomChange(Math.min(100, zoom + 10))}
        aria-label="Zoom in"
        title="Zoom in"
      >
        <ZoomIn className="size-3.5" />
      </button>
      <button
        type="button"
        className="grid size-8 place-items-center rounded hover:bg-slate-100"
        onClick={onToggleFullscreen}
        aria-label="Fullscreen"
        title="Fullscreen (F11)"
      >
        <Maximize2 className="size-3.5" />
      </button>
      <button
        type="button"
        className={`grid size-8 place-items-center rounded hover:bg-slate-100 ${styleTheme ? "bg-slate-100 text-slate-900" : ""}`}
        onClick={onToggleTheme}
        aria-label="Toggle color theme"
        aria-pressed={styleTheme === "dark"}
        title="Toggle color theme"
      >
        <SunMoon className="size-3.5" />
      </button>
      {onSave ? (
        <button
          type="button"
          className="grid size-8 place-items-center rounded hover:bg-slate-100"
          onClick={onSave}
          aria-label="Save"
          title="Save (Ctrl/Cmd + S)"
        >
          <Save className="size-3.5" />
        </button>
      ) : null}
      {previewUrl || onPublish ? (
        <div className="ml-1 flex h-8 items-stretch overflow-hidden rounded-lg border border-slate-200 bg-white">
          <button
            type="button"
            className={`inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium hover:bg-slate-50 ${codeOpen ? "bg-slate-100 text-slate-900" : "text-slate-600"}`}
            onClick={onToggleCode}
            aria-expanded={codeOpen}
            aria-label="Code"
            title="Open code editor"
          >
            <span className="font-mono text-[10px]" aria-hidden="true">&lt;/&gt;</span>
            Code
          </button>
          <span className="my-1 w-px bg-slate-200" aria-hidden="true" />
          {previewUrl ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-inset"
              onClick={() => {
                const safePreviewUrl = sanitizeTrustedPublicUrl(previewUrl);
                if (safePreviewUrl) window.open(safePreviewUrl, "_blank", "noopener,noreferrer");
              }}
              aria-label="Preview"
              title="Open preview in a new tab"
            >
              <Eye className="size-3.5" aria-hidden="true" />
              Preview
            </button>
          ) : null}
          {onPublish ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 bg-slate-900 px-3 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-inset"
              onClick={onPublish}
              disabled={disabled}
              aria-label="Publish page"
              title="Publish page"
            >
              <Rocket className="size-3.5" aria-hidden="true" />
              Publish
            </button>
          ) : null}
        </div>
      ) : null}
      {toolbarActions}
    </div>
  );
}
