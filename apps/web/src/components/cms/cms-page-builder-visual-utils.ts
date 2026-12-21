import type { CmsBlock } from "@universal-music-store/platform-data";
import {
  UVS_DEFINITIONS,
  type VisualComponentDefinition,
} from "@/lib/visual-editor/component-definitions";
import { sanitizeVisualPropertyValue } from "./cms-page-builder-preview";
import { makeCmsId } from "./cms-page-builder-model";

export const CMS_PAGE_DOM_BLOCK_ID = "__cms-page-dom__";
const CMS_PAGE_DOM_BLOCK_TYPE = "cms_page_dom";

export function pageDomBlock(): CmsBlock {
  return {
    id: CMS_PAGE_DOM_BLOCK_ID,
    type: CMS_PAGE_DOM_BLOCK_TYPE,
    props: { domOverrides: {} },
  };
}

export function isPageDomBlock(block: CmsBlock): boolean {
  return block.id === CMS_PAGE_DOM_BLOCK_ID || block.type === CMS_PAGE_DOM_BLOCK_TYPE;
}

export function visualIconPath(definition: VisualComponentDefinition) {
  const icon =
    definition.image?.replace(/^icons\//, "") ??
    definition.markup.match(/icons\/([^"'\s]+)/i)?.[1] ??
    (definition.type.includes("image")
      ? "image.svg"
      : definition.type.includes("video")
        ? "video.svg"
        : "icon.svg");
  return `/editor-icons/${icon}`;
}

export function visualDefinitionForBlock(block: CmsBlock | null | undefined) {
  const type = block?.componentId?.startsWith("visual:")
    ? block.componentId.slice("visual:".length)
    : undefined;
  return type
    ? UVS_DEFINITIONS.find((definition) => definition.type === type)
    : undefined;
}

function visualMarkupTarget(
  root: Element,
  property: VisualComponentDefinition["properties"][number],
) {
  return property.child ? (root.querySelector(property.child) ?? root) : root;
}

function replaceWithSanitizedHtml(
  target: Element,
  html: string,
  ownerDocument: Document,
) {
  // lgtm[js/xss-through-dom]: html is sanitized by sanitizeVisualPropertyValue before parsing.
  const parsed = new DOMParser().parseFromString(html, "text/html");
  target.replaceChildren(
    ...Array.from(parsed.body.childNodes, (node) =>
      ownerDocument.importNode(node, true),
    ),
  );
}

export function visualMarkupWithProperty(
  markup: string,
  definition: VisualComponentDefinition,
  key: string,
  value: string,
) {
  if (typeof DOMParser === "undefined") return markup;
  const document = new DOMParser().parseFromString(
    `<body>${markup}</body>`,
    "text/html",
  );
  const root = document.body.firstElementChild;
  const property = definition.properties.find((item) => item.key === key);
  if (!root || !property) return markup;
  const safeValue = sanitizeVisualPropertyValue(property, value);
  if (
    !property.child &&
    definition.lifecycle?.onChange(root as HTMLElement, key, safeValue)
  ) {
    return document.body.innerHTML;
  }
  if (key === "size" && /^H[1-6]$/i.test(root.tagName)) {
    const replacement = document.createElement(`h${value}`);
    replacement.innerHTML = root.innerHTML;
    for (const attribute of Array.from(root.attributes))
      replacement.setAttribute(attribute.name, attribute.value);
    root.replaceWith(replacement);
  } else {
    const target = visualMarkupTarget(root, property);
    const attribute = property.htmlAttr ?? property.key;
    if (attribute === "innerHTML")
      replaceWithSanitizedHtml(target, safeValue, document);
    else if (attribute === "nodeName") {
      const replacement = document.createElement(value.toLowerCase());
      replacement.innerHTML = target.innerHTML;
      for (const item of Array.from(target.attributes))
        replacement.setAttribute(item.name, item.value);
      target.replaceWith(replacement);
    } else if (property.inputtype === "checkbox") {
      if (value === "true") target.setAttribute(attribute, "");
      else target.removeAttribute(attribute);
    } else target.setAttribute(attribute, value);
  }
  return document.body.innerHTML;
}

export function visualInitialProps(definition: VisualComponentDefinition) {
  const props: Record<string, unknown> = {};
  if (typeof DOMParser === "undefined") return props;
  const document = new DOMParser().parseFromString(
    `<body>${definition.markup}</body>`,
    "text/html",
  );
  const root = document.body.firstElementChild;
  if (!root) return props;
  for (const property of definition.properties) {
    const target = visualMarkupTarget(root, property);
    const attribute = property.htmlAttr ?? property.key;
    if (attribute === "innerHTML") props[property.key] = target.innerHTML;
    else if (attribute === "nodeName")
      props[property.key] = root.tagName.slice(1);
    else if (property.inputtype === "checkbox")
      props[property.key] = target.hasAttribute(attribute);
    else
      props[property.key] =
        target.getAttribute(attribute) ?? property.options?.[0]?.value ?? "";
  }
  return props;
}

export function createVisualPrimitiveBlock(
  definition: VisualComponentDefinition,
  id = makeCmsId(),
): CmsBlock {
  return {
    id,
    type: "visual_primitive",
    componentId: `visual:${definition.type}`,
    props: {
      sourceType: definition.type,
      sourceName: definition.name,
      markup: definition.markup,
      ...visualInitialProps(definition),
    },
  };
}
