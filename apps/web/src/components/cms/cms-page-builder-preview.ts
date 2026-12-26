import type {
  CmsBlock,
  CmsComponentDefinition,
} from "@universal-music-store/platform-data";
import {
  getCmsComponentDefinition,
} from "@universal-music-store/platform-data";
import { sanitizeCmsHtml } from "@universal-music-store/validation";
import type { VisualBuilderProperty } from "@/lib/visual-editor/component-definitions";

function text(value: unknown, fallback = "") {
  return String(value ?? fallback);
}

function escapeHtml(value: unknown) {
  return text(value).replace(
    /[&<>\"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character] ?? character,
  );
}

function resolvedComponentProps(
  definition: CmsComponentDefinition | undefined,
  variantId: string | undefined,
  props: Record<string, unknown>,
) {
  const defaults = Object.fromEntries(
    (definition?.props ?? [])
      .filter((item) => item.defaultValue !== undefined)
      .map((item) => [item.key, item.defaultValue]),
  );
  const variant = definition?.variants.find(
    (item) => item.id === (variantId ?? definition.defaultVariantId),
  );
  return { ...defaults, ...(variant?.props ?? {}), ...props };
}

/** Keep the live canvas subject to the same HTML policy as published CMS output. */
export function sanitizeVisualPropertyValue(
  property: VisualBuilderProperty,
  value: string,
): string {
  if (property.htmlAttr === "innerHTML" || property.key === "innerHTML") {
    return sanitizeCmsHtml(value);
  }
  const attribute = property.htmlAttr ?? property.key;
  if (property.inputtype !== "url" && attribute !== "href" && attribute !== "src") {
    return value;
  }
  const trimmed = value.trim();
  if (
    /[\u0000-\u001f\u007f]/.test(trimmed) ||
    trimmed.startsWith("//") ||
    /^(?:javascript|vbscript|data):/i.test(trimmed)
  ) {
    return "";
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(trimmed) && !/^(?:https?|mailto|tel):/i.test(trimmed)) {
    return "";
  }
  return trimmed;
}

export function cmsPreviewMutationNodeId(nodeId: string): string {
  return nodeId.split("::", 1)[0];
}

export function createComponentCanvasPreviewBlock(
  definition: CmsComponentDefinition,
  variantId: string,
): CmsBlock {
  return {
    id: `canvas-${definition.id}-${variantId}`,
    type: definition.id.replaceAll("-", "_"),
    componentId: definition.id,
    variantId,
    props: resolvedComponentProps(definition, variantId, {}),
    slots: Object.fromEntries(definition.slots.map((slot) => [slot.name, []])),
  };
}

export function componentCanvasDocument(
  block: CmsBlock,
  suppliedDefinition?: CmsComponentDefinition,
) {
  const definition =
    suppliedDefinition ??
    getCmsComponentDefinition(block.componentId ?? block.type);
  const props = resolvedComponentProps(
    definition,
    block.variantId,
    block.props ?? {},
  );
  const escape = (value: unknown) => escapeHtml(String(value ?? ""));
  const generatedFields = (definition?.props ?? [])
    .filter(
      (item) =>
        item.type === "text" ||
        item.type === "rich-text" ||
        item.type === "url",
    )
    .slice(0, 8)
    .map((item) => {
      const value = escape(props[item.key]);
      const content = `<p data-cms-prop="${escape(item.key)}" contenteditable="true">${value}</p>`;
      return `<div><small>${escape(item.label)}</small>${item.type === "url" ? `<a data-cms-prop="${escape(item.key)}" href="${value}" contenteditable="true">${value}</a>` : content}</div>`;
    })
    .join("");
  const markup = definition?.markup?.trim()
    ? sanitizeCmsHtml(definition.markup)
    : `<section data-cms-node="${escape(block.id)}">${generatedFields || `<h2 data-cms-prop="name" contenteditable="true">${escape(definition?.name ?? block.type)}</h2>`}</section>`;
  const styles = String(definition?.styles ?? "")
    .replace(/<\/style/gi, "")
    .replace(/@import[^;]+;?/gi, "")
    .replace(/url\s*\([^)]*\)/gi, "none");
  const serializeScriptData = (value: unknown) =>
    JSON.stringify(value)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  const serializedBlockId = serializeScriptData(block.id);
  const serializedProps = serializeScriptData(props);
  const serializedSlots = serializeScriptData(definition?.slots ?? []);
  const rootMarkup = markup.includes("data-cms-node")
    ? markup
    : `<div data-cms-node="${escape(block.id)}">${markup}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:24px;font:14px/1.5 system-ui;color:#172033;background:#f8fafc}[data-cms-node]{min-height:32px;outline:1px solid #d9e0ea;outline-offset:3px}[data-cms-slot]{margin-top:16px;padding:18px;border:2px dashed #93c5fd;border-radius:8px;display:grid;gap:4px;color:#475569}${styles}</style></head><body>${rootMarkup}<script>const blockId=${serializedBlockId};const props=${serializedProps};const slots=${serializedSlots};const targetOrigin=()=>{try{return document.referrer?new URL(document.referrer).origin:location.origin}catch{return location.origin}};const emit=(payload)=>parent.postMessage({source:'cms-component-canvas-mutation',id:blockId,...payload},targetOrigin());document.querySelectorAll('[data-cms-prop]').forEach((node)=>{const key=node.dataset.cmsProp;if(props[key]!==undefined&&node.innerHTML!==props[key]&&node.children.length===0)node.textContent=String(props[key]);if(node.matches('[contenteditable=true]'))node.addEventListener('input',()=>emit({property:key,value:node.innerHTML}));});const root=document.querySelector('[data-cms-node]');slots.forEach((slot)=>{if(!root.querySelector('[data-cms-slot="'+CSS.escape(slot.name)+'"]')){const drop=document.createElement('div');drop.dataset.cmsSlot=slot.name;drop.dataset.cmsNode=blockId+'::slot::'+slot.name;drop.tabIndex=0;const label=document.createElement('strong');label.textContent=String(slot.label||slot.name);const hint=document.createElement('span');hint.textContent='Drop a component here';drop.append(label,hint);drop.addEventListener('dragover',(event)=>{event.preventDefault();drop.dataset.dragover='true'});drop.addEventListener('dragleave',()=>delete drop.dataset.dragover);drop.addEventListener('drop',(event)=>{event.preventDefault();delete drop.dataset.dragover;const componentId=event.dataTransfer&&event.dataTransfer.getData('application/x-cms-component-id');if(componentId)emit({event:'slot-drop',slot:slot.name,componentId})});root.append(drop);}});emit({event:'ready'});</script></body></html>`;
}
