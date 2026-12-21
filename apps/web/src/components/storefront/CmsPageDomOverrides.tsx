"use client";

import { useEffect } from "react";
import { normalizeCmsDomAttribute, normalizeCmsDomStyle } from "@/lib/cms-dom-edit";

type Props = {
  overrides: Record<string, Record<string, string>>;
};

function decorateNodes() {
  for (const node of Array.from(document.body.querySelectorAll<HTMLElement>("*:not(script):not(style):not(noscript)"))) {
    if (node.dataset.cmsId) continue;
    const path: number[] = [];
    let current: Element | null = node;
    while (current && current !== document.body) {
      path.unshift(Array.prototype.indexOf.call(current.parentElement?.children ?? [], current));
      current = current.parentElement;
    }
    node.dataset.cmsId = `cms-dom-${path.join("-")}`;
  }
}

function applyOverride(node: HTMLElement, property: string, value: string) {
  if (property === "textContent" && node.children.length === 0) {
    node.textContent = value.replace(/[<>]/g, "");
    return;
  }
  if (property === "href" && node instanceof HTMLAnchorElement && /^(?:https?:|mailto:|tel:|\/|#)/i.test(value)) {
    node.href = value;
    return;
  }
  if (property === "src" && (node instanceof HTMLImageElement || node instanceof HTMLVideoElement) && /^(?:https?:|\/|#)/i.test(value)) {
    node.src = value;
    return;
  }
  const style = normalizeCmsDomStyle(property, value);
  if (style) {
    node.style.setProperty(style.slice("style.".length), value);
    return;
  }
  const attribute = normalizeCmsDomAttribute(property, value);
  if (attribute) {
    const name = attribute.slice("attribute.".length);
    if (value.trim()) node.setAttribute(name, value.trim());
    else node.removeAttribute(name);
  }
}

export function CmsPageDomOverrides({ overrides }: Props) {
  useEffect(() => {
    decorateNodes();
    for (const [id, properties] of Object.entries(overrides)) {
      const node = document.querySelector<HTMLElement>(`[data-cms-id="${CSS.escape(id)}"]`);
      if (!node) continue;
      for (const [property, value] of Object.entries(properties)) applyOverride(node, property, value);
    }
  }, [overrides]);

  return null;
}
