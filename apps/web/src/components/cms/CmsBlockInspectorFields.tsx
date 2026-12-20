"use client";

import type { CmsBlock, CmsComponentDefinition } from "@universal-music-store/platform-data";
import { ChevronDown } from "lucide-react";
import type { VisualComponentDefinition } from "@/lib/visual-editor/component-definitions";

function text(value: unknown, fallback = "") {
  return String(value ?? fallback);
}

export const LAYOUT_FIELDS = [
  ["maxWidth", "Max width"],
  ["minHeight", "Min height"],
  ["paddingBlock", "Vertical padding"],
  ["paddingInline", "Horizontal padding"],
  ["marginBlock", "Vertical margin"],
  ["marginInline", "Horizontal margin"],
  ["display", "Display"],
  ["position", "Position"],
  ["inset", "Inset"],
  ["fontSize", "Font size"],
  ["fontWeight", "Font weight"],
  ["color", "Text color"],
  ["backgroundColor", "Background"],
  ["borderRadius", "Radius"],
  ["gap", "Gap"],
  ["gridTemplateColumns", "Grid columns"],
  ["alignItems", "Align items"],
  ["justifyContent", "Justify content"],
  ["boxShadow", "Shadow"],
  ["backgroundSize", "Background size"],
  ["backgroundPosition", "Background position"],
] as const;

export function propertyLabel(key: string) {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (value) => value.toUpperCase())
    .replace(/^Col(\d)/, "Column $1");
}

export const inspectorLabelClass = "block text-[11px] font-medium text-slate-600";
export const inspectorInputClass = "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";
export const inspectorTextareaClass = "mt-1 min-h-20 w-full resize-y rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-5 text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";
export const inspectorSelectClass = inspectorInputClass;

export function LayoutFields({
  block,
  disabled,
  onChange,
  onAccessibilityChange,
}: {
  block: CmsBlock;
  disabled: boolean;
  onChange: (_layout: Record<string, unknown>) => void;
  onAccessibilityChange: (_accessibility: Record<string, unknown>) => void;
}) {
  const layout =
    block.props.layout && typeof block.props.layout === "object"
      ? (block.props.layout as Record<string, unknown>)
      : {};
  const accessibility =
    block.props.accessibility && typeof block.props.accessibility === "object"
      ? (block.props.accessibility as Record<string, unknown>)
      : {};
  return (
    <details className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" open>
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-3 text-xs font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
        <span>Layout &amp; accessibility</span>
        <ChevronDown className="size-3.5 text-slate-400" />
      </summary>
      <div className="grid grid-cols-2 gap-3 border-t border-slate-200 bg-slate-50/60 p-3">
        {LAYOUT_FIELDS.map(([key, label]) => (
          <label key={key} className={inspectorLabelClass}>
            {label}
            <input
              className={inspectorInputClass}
              value={text(layout[key])}
              onChange={(event) =>
                onChange({ ...layout, [key]: event.target.value })
              }
              disabled={disabled}
              placeholder="auto"
            />
          </label>
        ))}
        <label className={`col-span-2 ${inspectorLabelClass}`}>
          Semantic element
          <select
            className={inspectorSelectClass}
            value={text(accessibility.semanticTag, "section")}
            onChange={(event) =>
              onAccessibilityChange({
                ...accessibility,
                semanticTag: event.target.value,
              })
            }
            disabled={disabled}
          >
            {[
              "div",
              "section",
              "article",
              "header",
              "nav",
              "main",
              "aside",
              "footer",
            ].map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </label>
        {["ariaLabel", "ariaDescription", "role", "tabIndex"].map((key) => (
          <label key={key} className={inspectorLabelClass}>
            {propertyLabel(key)}
            <input
              className={inspectorInputClass}
              value={text(accessibility[key])}
              onChange={(event) =>
                onAccessibilityChange({
                  ...accessibility,
                  [key]: event.target.value,
                })
              }
              disabled={disabled}
            />
          </label>
        ))}
        <p className="col-span-2 text-[10px] leading-4 text-slate-400">
          Responsive overrides are stored with the component instance and
          applied by the storefront preview.
        </p>
      </div>
    </details>
  );
}

export function BlockPropertyFields({
  block,
  definition,
  disabled,
  onChange,
  focus,
  onPickMedia,
}: {
  block: CmsBlock;
  definition?: CmsComponentDefinition;
  disabled: boolean;
  onChange: (_key: string, _value: unknown) => void;
  focus?: { propertyKey?: string; arrayIndex?: number };
  onPickMedia?: (_key: string) => void;
}) {
  const registryProps = definition?.props ?? [];
  const keys = focus?.propertyKey
    ? [focus.propertyKey]
    : registryProps.length
      ? registryProps.map((item) => item.key)
      : (definition?.props.map((item) => item.key) ?? []);
  if (!keys.length)
    return (
      <p className="text-xs text-slate-500">
        This custom block has no typed controls. Use the structured settings
        below.
      </p>
    );
  return (
    <div className="space-y-3">
      {keys.map((key) => {
        const registryProp = registryProps.find((item) => item.key === key);
        const rawValue = block.props[key];
        const value =
          focus?.arrayIndex !== undefined && Array.isArray(rawValue)
            ? rawValue[focus.arrayIndex]
            : rawValue;
        if (focus?.arrayIndex !== undefined && Array.isArray(rawValue))
          return (() => {
            const arrayIndex = focus.arrayIndex;
            const item = rawValue[arrayIndex];
            if (
              key === "tiles" &&
              item &&
              typeof item === "object" &&
              !Array.isArray(item)
            ) {
              const tile = item as Record<string, unknown>;
              return (
                <div
                  key={key}
                  className="space-y-2 rounded border border-slate-200 bg-slate-50 p-2.5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    Category tile {arrayIndex + 1}
                  </p>
                  {(["title", "subtitle", "linkLabel", "href"] as const).map(
                    (field) => (
                      <label
                        key={field}
                        className={inspectorLabelClass}
                      >
                        {propertyLabel(field)}
                        <input
                          className={inspectorInputClass}
                          value={text(tile[field])}
                          onChange={(event) => {
                            const next = [...rawValue];
                            next[arrayIndex] = {
                              ...tile,
                              [field]: event.target.value,
                            };
                            onChange(key, next);
                          }}
                          disabled={disabled}
                        />
                      </label>
                    ),
                  )}
                  <label className={inspectorLabelClass}>
                    Background image URL
                    <input
                    className={inspectorInputClass}
                      value={text(tile.imageUrl)}
                      onChange={(event) => {
                        const next = [...rawValue];
                        next[arrayIndex] = {
                          ...tile,
                          imageUrl: event.target.value,
                        };
                        onChange(key, next);
                      }}
                      disabled={disabled}
                      placeholder="https://..."
                    />
                  </label>
                  {onPickMedia ? (
                    <button
                      type="button"
                      className="h-8 w-full rounded border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      onClick={() => onPickMedia(`tiles:${arrayIndex}`)}
                      disabled={disabled}
                    >
                      Choose from catalog media
                    </button>
                  ) : null}
                </div>
              );
            }
            return (
              <label key={key} className={inspectorLabelClass}>
                {registryProp?.label ?? propertyLabel(key)}
                <textarea
                  className={`${inspectorTextareaClass} font-mono text-[11px]`}
                  value={JSON.stringify(value ?? {}, null, 2)}
                  onChange={(event) => {
                    try {
                      const next = [...rawValue];
                      next[arrayIndex] = JSON.parse(event.target.value);
                      onChange(key, next);
                    } catch {
                      /* Keep the draft editable until it is valid JSON. */
                    }
                  }}
                  disabled={disabled}
                />
              </label>
            );
          })();
        if (typeof value === "boolean")
          return (
            <label
              key={key}
              className="flex items-center gap-2 text-xs text-slate-600"
            >
              <input
                type="checkbox"
                checked={value}
                onChange={(event) => onChange(key, event.target.checked)}
                disabled={disabled}
              />
              {registryProp?.label ?? propertyLabel(key)}
            </label>
          );
        if (Array.isArray(value))
          return (
            <label key={key} className={inspectorLabelClass}>
              {registryProp?.label ?? propertyLabel(key)}
              <textarea
                className={`${inspectorTextareaClass} font-mono text-[11px]`}
                value={JSON.stringify(value, null, 2)}
                onChange={(event) => {
                  try {
                    onChange(key, JSON.parse(event.target.value));
                  } catch {
                    /* Keep the draft editable until it is valid JSON. */
                  }
                }}
                disabled={disabled}
              />
            </label>
          );
        const multiline =
          key === "html" ||
          key === "hours" ||
          key === "slugs" ||
          (key === "title" && block.type === "hero") ||
          key.endsWith("Body");
        if (key === "mediaType")
          return (
            <label key={key} className={inspectorLabelClass}>
              {registryProp?.label ?? "Hero media type"}
              <select
                className={inspectorSelectClass}
                value={text(value, "image")}
                onChange={(event) => onChange(key, event.target.value)}
                disabled={disabled}
              >
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
            </label>
          );
        return (
          <label key={key} className={inspectorLabelClass}>
            {registryProp?.label ?? propertyLabel(key)}
            {multiline ? (
              <textarea
                className={inspectorTextareaClass}
                value={text(value)}
                onChange={(event) => onChange(key, event.target.value)}
                disabled={disabled}
              />
            ) : (
              <input
                type={key === "heightPx" ? "number" : "text"}
                className={inspectorInputClass}
                value={text(value)}
                onChange={(event) =>
                  onChange(
                    key,
                    key === "heightPx"
                      ? Number(event.target.value) || 0
                      : event.target.value,
                  )
                }
                disabled={disabled}
                placeholder={
                  key.endsWith("Url") || key === "href"
                    ? "https:// or /path"
                    : undefined
                }
              />
            )}
            {onPickMedia &&
            (key === "imageUrl" || key === "videoUrl" || key === "src") ? (
              <button
                type="button"
                className="mt-1 h-8 w-full rounded border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                onClick={() => onPickMedia(key)}
                disabled={disabled}
              >
                Choose from catalog media
              </button>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}

export function VisualPropertyFields({
  block,
  definition,
  disabled,
  onChange,
  onPickMedia,
}: {
  block: CmsBlock;
  definition: VisualComponentDefinition;
  disabled: boolean;
  onChange: (_key: string, _value: string | boolean) => void;
  onPickMedia?: (_key: string) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-[10px] leading-4 text-slate-400">
        Properties are copied from the VisualEditor component registration and apply to
        the source markup.
      </p>
      {definition.properties.map((property) => {
        const raw = block.props[property.key];
        const value = typeof raw === "boolean" ? raw : text(raw);
        const options = property.options?.length
          ? property.options
          : property.validValues?.map((item) => ({ value: item, text: item }));
        if (property.inputtype === "checkbox") {
          return (
            <label
              key={property.key}
              className="flex items-center gap-2 text-xs text-slate-600"
            >
              <input
                type="checkbox"
                checked={Boolean(raw)}
                onChange={(event) =>
                  onChange(property.key, event.target.checked)
                }
                disabled={disabled}
              />
              {property.name}
            </label>
          );
        }
        if (property.inputtype === "select" && options?.length) {
          return (
            <label
              key={property.key}
              className={inspectorLabelClass}
            >
              {property.name}
              <select
                className={inspectorSelectClass}
                value={String(value)}
                onChange={(event) => onChange(property.key, event.target.value)}
                disabled={disabled}
              >
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.text}
                  </option>
                ))}
              </select>
            </label>
          );
        }
        const multiline =
          property.inputtype === "textarea" || property.key === "innerHTML";
        return (
          <label
            key={property.key}
            className={inspectorLabelClass}
          >
            {property.name}
            {multiline ? (
              <textarea
                className={inspectorTextareaClass}
                value={String(value)}
                onChange={(event) => onChange(property.key, event.target.value)}
                disabled={disabled}
              />
            ) : (
              <input
                type={
                  property.inputtype === "number"
                    ? "number"
                    : property.inputtype === "url"
                      ? "url"
                      : "text"
                }
                className={inspectorInputClass}
                value={String(value)}
                onChange={(event) => onChange(property.key, event.target.value)}
                disabled={disabled}
              />
            )}
            {property.inputtype === "image" && onPickMedia ? (
              <button
                type="button"
                className="mt-1 h-8 w-full rounded border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                onClick={() => onPickMedia(property.key)}
                disabled={disabled}
              >
                Choose from catalog media
              </button>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}
