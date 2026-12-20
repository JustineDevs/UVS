import type { CmsPreviewTarget } from "./cms-preview-selection";
import {
  inspectorInputClass,
  inspectorLabelClass,
  inspectorTextareaClass,
} from "./CmsBlockInspectorFields";

const STYLE_PROPERTIES = [
  "width",
  "height",
  "min-width",
  "max-width",
  "margin",
  "padding",
  "gap",
  "display",
  "position",
  "color",
  "background-color",
  "background-size",
  "background-position",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "border",
  "border-radius",
  "box-shadow",
] as const;

export function CmsInspectorElementProperties({
  target,
  tab,
  disabled,
  onMutation,
}: {
  target: CmsPreviewTarget;
  tab: "content" | "style";
  disabled: boolean;
  onMutation: (_property: string, _value: string) => void;
}) {
  return (
    <div
      key={target.id}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
    >
      <div>
        <p className="text-xs font-semibold text-slate-900">Element properties</p>
        <p className="mt-0.5 text-[10px] text-slate-400">
          {target.tagName ?? "element"} · {target.id}
        </p>
      </div>
      {tab === "content" && target.text ? (
        <label className={inspectorLabelClass}>
          Content
          <textarea
            defaultValue={target.text}
            className={inspectorTextareaClass}
            disabled={disabled}
            onChange={(event) => onMutation("textContent", event.target.value)}
            onBlur={(event) => onMutation("textContent", event.target.value)}
          />
        </label>
      ) : null}
      {tab === "content" && target.href ? (
        <label className={inspectorLabelClass}>
          Link URL
          <input
            defaultValue={target.href}
            className={inspectorInputClass}
            disabled={disabled}
            onKeyDown={blurOnEnter}
            onBlur={(event) => onMutation("href", event.target.value)}
          />
        </label>
      ) : null}
      {tab === "content" && target.src ? (
        <label className={inspectorLabelClass}>
          Image URL
          <input
            defaultValue={target.src}
            className={inspectorInputClass}
            disabled={disabled}
            onKeyDown={blurOnEnter}
            onBlur={(event) => onMutation("src", event.target.value)}
          />
        </label>
      ) : null}
      {tab === "style" ? (
        <div className="grid grid-cols-2 gap-2">
          {STYLE_PROPERTIES.map((property) => (
            <label key={property} className={inspectorLabelClass}>
              {property}
              <input
                defaultValue={target.style?.[property] ?? ""}
                className={inspectorInputClass}
                disabled={disabled}
                onKeyDown={blurOnEnter}
                onBlur={(event) =>
                  onMutation(`style.${property}`, event.target.value)
                }
              />
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function blurOnEnter(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.key === "Enter") {
    event.preventDefault();
    event.currentTarget.blur();
  }
}
