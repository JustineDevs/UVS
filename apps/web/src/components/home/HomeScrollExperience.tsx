"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CatalogProductCard } from "@/components/CatalogProductCard";
import { HomeHeroLead } from "@/components/home/HomeHeroLead";
import { HomeHeroProductCard } from "@/components/home/HomeHeroProductCard";
import { HomeHeroHighlights } from "@/components/home/HomeHeroHighlights";
import type { Product } from "@universal-music-store/types";
import type { CmsBlock, StorefrontHomePayload, StorefrontHomeSectionLayout } from "@universal-music-store/platform-data";
import type { HomepageSocialProof } from "@/lib/homepage-social-proof";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect, useRef, useEffect, type CSSProperties } from "react";
import { batchScrollRevealChildren } from "@/lib/gsap-scroll-system";
import { normalizeCmsDomAttribute, normalizeCmsDomStyle } from "@/lib/cms-dom-edit";
import { sanitizeCmsHtml } from "@universal-music-store/validation";
import { addCartLine } from "@/lib/cart";
import { trackAddToCart } from "@/lib/analytics";
import { isVariantSellable } from "@/components/product-variant-rules";
import { useHydrated } from "@/lib/use-hydrated";
import { getProductStarterKit } from "@/components/ProductStarterKit";
import { isKnownUnavailableExternalImage } from "@/lib/image-helpers";

gsap.registerPlugin(ScrollTrigger);

type Props = {
  products: Product[];
  home: StorefrontHomePayload;
  socialProof: {
    customerCount: number;
    reviewSummary: HomepageSocialProof;
  };
  selectionMode?: boolean;
  visualBlocks?: CmsBlock[];
};

type Partner = {
  name: string;
  href: string;
  logo: string;
  logoClass?: string;
};

type HeroStyle = StorefrontHomePayload["hero"]["style"];

function sectionStyle(layout?: StorefrontHomeSectionLayout): CSSProperties | undefined {
  if (!layout) return undefined;
  return {
    maxWidth: layout.maxWidth || undefined,
    minHeight: layout.minHeight || undefined,
    paddingBlock: layout.paddingBlock || undefined,
    paddingInline: layout.paddingInline || undefined,
    marginInline: layout.maxWidth ? "auto" : undefined,
  };
}

function heroLeadToneClass(style: HeroStyle["textTone"]): string {
  if (style === "neutral") return "text-on-surface-variant";
  if (style === "muted") return "text-on-surface-variant/90";
  return "text-primary/80";
}

function heroHeadlineToneClass(style: HeroStyle["textTone"]): string {
  if (style === "neutral") return "text-on-surface";
  if (style === "muted") return "text-on-surface-variant";
  return "text-primary";
}

function heroLeadWidthClass(style: HeroStyle["contentWidth"]): string {
  if (style === "extra") return "max-w-2xl";
  if (style === "wide") return "max-w-xl";
  return "max-w-md";
}

function hasProductImage(product: Product): boolean {
  return product.images.some(({ imageUrl }) => {
    const url = imageUrl?.trim();
    return Boolean(url) && !isKnownUnavailableExternalImage(url);
  });
}

const PARTNERS: Partner[] = [
  {
    name: "Alesis",
    href: "https://www.alesis.com/",
    logo: "/UVS/partners/Alesis/Alesis.png",
  },
  {
    name: "BOSS Katana",
    href: "https://www.boss.info/global/categories/amplifiers/katana/",
    logo: "/UVS/partners/BOSS KATANA GEN/boss-katana-gen.png",
    logoClass: "scale-[1.8]",
  },
  {
    name: "Blackstar",
    href: "https://blackstaramps.com/",
    logo: "/UVS/partners/Blackstar_Amps/Blackstar_Amps_id13CxzVOg_0.png",
  },
  {
    name: "Cort",
    href: "https://www.cortguitars.com/",
    logo: "/UVS/partners/Cort/Cort.png",
  },
  {
    name: "Davis",
    href: "https://www.davisguitars.com/",
    logo: "/UVS/partners/Davis/Davis_Logo_Black.png",
  },
  {
    name: "J&T Express",
    href: "https://www.jtexpress.ph/",
    logo: "/UVS/partners/JT_Express/JT_Express_idJtGBWzG2_0.png",
  },
  {
    name: "Jasmine",
    href: "https://www.jasmineguitars.com/",
    logo: "/UVS/partners/Jasmine/Jasmine.png",
  },
  {
    name: "Lyric",
    href: "https://www.lyric.ph/",
    logo: "/UVS/partners/Lyric/Lyric.png",
    logoClass: "scale-[1.35]",
  },
  {
    name: "Marshall",
    href: "https://marshall.com/",
    logo: "/UVS/partners/Marshall/Marshal-Logo.svg",
  },
  {
    name: "NUX",
    href: "https://nuxaudio.com/",
    logo: "/UVS/partners/NUX/NUX-LOGO-B.png",
  },
  {
    name: "Roland",
    href: "https://www.roland.com/global/",
    logo: "/UVS/partners/Roland/Roland_idOYiKaf5__0.svg",
  },
  {
    name: "Severo",
    href: "https://www.facebook.com/SeveroGuitars/",
    logo: "/UVS/partners/Severo/Severo-guitars.png",
    logoClass: "scale-[1.8]",
  },
  {
    name: "Squier by Fender",
    href: "https://www.fender.com/collections/squier",
    logo: "/UVS/partners/Squeir by Fender/squier-by-fender-logo.png",
    logoClass: "scale-[1.8]",
  },
  {
    name: "Thomson",
    href: "https://www.thomson.ph/",
    logo: "/UVS/partners/Thomson/thomson-logo(0).png",
  },
  {
    name: "Yamaha",
    href: "https://www.yamaha.com/",
    logo: "/UVS/partners/Yamaha/yamaha-logo.png",
    logoClass: "scale-[1.8]",
  },
];

/**
 * Home layout with hero stagger and scroll reveals (GSAP ScrollTrigger).
 * Copy and images come from admin CMS (Supabase).
 */
export function HomeScrollExperience({
  products,
  home,
  selectionMode = false,
  visualBlocks = [],
}: Props) {
  const router = useRouter();
  const clientReady = useHydrated();
  const rootRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const partnersRef = useRef<HTMLDivElement>(null);
  const latestHeaderRef = useRef<HTMLDivElement>(null);
  const productsGridRef = useRef<HTMLDivElement>(null);

  const selectedTargetRef = useRef<HTMLElement | null>(null);
  const selectionRefreshFrameRef = useRef<number | null>(null);
  const selectionEpochRef = useRef(0);

  useEffect(() => {
    if (!selectionMode) return;
    const parentOrigin = (() => {
      try {
        return document.referrer ? new URL(document.referrer).origin : window.location.origin;
      } catch {
        return window.location.origin;
      }
    })();

    const getCmsTarget = (eventTarget: EventTarget | null) => {
      if (!(eventTarget instanceof Element)) {
        return null;
      }
      if (!rootRef.current?.contains(eventTarget)) {
        return null;
      }
      return eventTarget.closest<HTMLElement>("[data-cms-id]");
    };

    const decorateEditorNodes = () => {
      const editorRoot = rootRef.current;
      if (!editorRoot) return;
      const rootIds = new Set([
        "storefront-header",
        "home-hero",
        "home-latest",
        "storefront-footer",
        "home-footer",
      ]);
      editorRoot.querySelectorAll<HTMLElement>("[data-cms-id]").forEach((node) => {
        if (rootIds.has(node.dataset.cmsId ?? "")) {
          node.dataset.cmsBlockId = node.dataset.cmsId;
        }
        node.dataset.uvsId ??= node.dataset.cmsId;
      });
      const nodes = Array.from(editorRoot.querySelectorAll<HTMLElement>("*:not(script):not(style)"));
      nodes.forEach((node) => {
        if (node.dataset.cmsId) {
          // Existing authored nodes already have a stable CMS ID, but they
          // still need the owning block ID so the parent editor can resolve a
          // canvas selection to the correct inspector model.
          const owner = node.closest<HTMLElement>("[data-cms-block-id]");
          if (owner?.dataset.cmsBlockId && node !== owner) {
            node.dataset.cmsBlockId ??= owner.dataset.cmsBlockId;
          }
          return;
        }
        const path: number[] = [];
        let current: Element | null = node;
        while (current && current !== editorRoot) {
          path.unshift(Array.prototype.indexOf.call(current.parentElement?.children ?? [], current));
          current = current.parentElement;
        }
        node.dataset.cmsId = `cms-dom-${path.join("-")}`;
        node.dataset.cmsLabel = node.tagName.toLowerCase();
        node.dataset.cmsGenerated = "true";
        node.dataset.uvsId = node.dataset.cmsId;
        const owner = node.closest<HTMLElement>("[data-cms-block-id]");
        if (owner?.dataset.cmsBlockId) {
          node.dataset.cmsBlockId = owner.dataset.cmsBlockId;
          if (owner.dataset.cmsBlockType === "visual_primitive") {
            const relativePath: number[] = [];
            let current: Element | null = node;
            while (current && current !== owner) {
              relativePath.unshift(Array.prototype.indexOf.call(current.parentElement?.children ?? [], current));
              current = current.parentElement;
            }
            node.dataset.cmsVisualPath = relativePath.join("-");
          }
        }
      });
    };
    decorateEditorNodes();
    document.body.dataset.uvsEditor = "true";
    const observer = new MutationObserver(decorateEditorNodes);
    observer.observe(document.body, { childList: true, subtree: true });

    let selectionOverlay: HTMLElement | null = null;
    const paintSelectionOverlay = (target: HTMLElement | null) => {
      selectionOverlay?.remove();
      selectionOverlay = null;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const overlay = document.createElement("div");
      overlay.dataset.uvsOverlay = "true";
      Object.assign(overlay.style, {
        position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`,
        width: `${rect.width}px`, height: `${rect.height}px`,
        minWidth: "2px", minHeight: "2px",
        pointerEvents: "none", outline: "2px solid #2563eb", zIndex: "2147483647",
      });
      const handle = document.createElement("button");
      handle.type = "button";
      handle.dataset.uvsHandle = "bottom-right";
      handle.setAttribute("aria-label", "Resize selected element");
      Object.assign(handle.style, {
        position: "absolute", right: "-5px", bottom: "-5px", width: "10px", height: "10px",
        padding: "0", border: "1px solid white", borderRadius: "2px", background: "#2563eb",
        cursor: "nwse-resize", pointerEvents: "auto",
      });
      let startX = 0;
      let startY = 0;
      let startWidth = 0;
      let startHeight = 0;
      const onPointerMove = (event: PointerEvent) => {
        target.style.width = `${Math.max(0, startWidth + event.clientX - startX)}px`;
        target.style.height = `${Math.max(0, startHeight + event.clientY - startY)}px`;
        overlay.style.width = target.style.width;
        overlay.style.height = target.style.height;
      };
      const onPointerUp = () => {
        const owner = target.closest<HTMLElement>("[data-cms-block-id]");
        window.parent.postMessage({ source: "cms-builder-dom-mutation", id: target.dataset.cmsId, blockId: owner?.dataset.cmsBlockId ?? null, visualPath: target.dataset.cmsVisualPath, prop: "style.width", value: target.style.width }, parentOrigin);
        window.parent.postMessage({ source: "cms-builder-dom-mutation", id: target.dataset.cmsId, blockId: owner?.dataset.cmsBlockId ?? null, visualPath: target.dataset.cmsVisualPath, prop: "style.height", value: target.style.height }, parentOrigin);
        handle.removeEventListener("pointermove", onPointerMove);
        handle.removeEventListener("pointerup", onPointerUp);
      };
      handle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const current = target.getBoundingClientRect();
        startX = event.clientX;
        startY = event.clientY;
        startWidth = current.width;
        startHeight = current.height;
        handle.setPointerCapture?.(event.pointerId);
        handle.addEventListener("pointermove", onPointerMove);
        handle.addEventListener("pointerup", onPointerUp, { once: true });
      });
      overlay.append(handle);
      document.body.append(overlay);
      selectionOverlay = overlay;
    };

    const sendTarget = (source: "cms-builder-hover" | "cms-builder" | "cms-builder-refresh", target: HTMLElement | null) => {
      if (source === "cms-builder") selectedTargetRef.current = target;
      if (!target) {
        window.parent.postMessage({ source, id: null, selectionEpoch: selectionEpochRef.current }, parentOrigin);
        return;
      }
      // React can replace preview nodes after the initial decoration pass. Keep
      // the selection bridge contract true at the point the node is reported.
      target.dataset.uvsId ??= target.dataset.cmsId;
      const rect = target.getBoundingClientRect();
      const block = target.closest<HTMLElement>("[data-cms-block-id]");
      const component = target.closest<HTMLElement>(
        "[data-cms-id]:not([data-cms-generated='true'])",
      );
      const componentId = component?.dataset.cmsId ?? "";
      const tileMatch = componentId.match(/^home-tile-(\d+)$/);
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      const media = target.closest<HTMLImageElement>("img[src]");
      const style = ["display", "position", "width", "height", "margin", "padding", "color", "background-color", "font-size", "font-weight", "border-radius", "gap", "align-items", "justify-content", "grid-template-columns", "min-width", "max-width", "min-height", "max-height", "line-height", "letter-spacing", "border", "box-shadow", "object-fit", "object-position", "background-size", "background-position"]
        .reduce<Record<string, string>>((out, key) => {
          const value = target.style.getPropertyValue(key);
          if (value) out[key] = value;
          return out;
        }, {});
      window.parent.postMessage(
        {
          source,
          id: target.dataset.cmsId,
          selectionEpoch: selectionEpochRef.current,
          label: target.dataset.cmsLabel ?? target.dataset.cmsId,
          blockId: block?.dataset.cmsBlockId ?? null,
          parentId: componentId && componentId !== target.dataset.cmsId ? componentId : null,
          propertyKey: tileMatch ? "tiles" : null,
          arrayIndex: tileMatch ? Number(tileMatch[1]) : null,
          tagName: target.tagName.toLowerCase(),
          text: target.children.length === 0 ? (target.textContent ?? "").slice(0, 2000) : "",
          href: anchor?.href ?? "",
          src: media?.src ?? "",
          visualPath: target.dataset.cmsVisualPath,
          style,
          attributes: [
            "id", "class", "title", "role", "aria-label", "aria-description", "tabindex",
          ].reduce<Record<string, string>>((out, key) => {
            const value = target.getAttribute(key);
            if (value !== null) out[key] = value;
            return out;
          }, {}),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        },
        parentOrigin,
      );
    };

    const onMutation = (event: MessageEvent<{
      source?: string;
      id?: string;
      prop?: string;
      value?: string;
    }>) => {
      if (
        event.source !== window.parent ||
        event.origin !== parentOrigin ||
        event.data?.source !== "cms-builder-dom-edit"
      ) return;
      const target = selectedTargetRef.current;
      if (!target || event.data?.id !== target.dataset.cmsId) return;
      let prop = event.data?.prop;
      const value = typeof event.data?.value === "string" ? event.data.value : "";
      if (!prop || value.length > 100_000) return;
      if (prop === "textContent" && target.children.length === 0) target.textContent = value;
      else if (prop === "href" && target instanceof HTMLAnchorElement) target.href = value;
      else if (prop === "src" && target instanceof HTMLImageElement) target.src = value;
      else if (prop.startsWith("attribute.")) {
        const attribute = normalizeCmsDomAttribute(prop, value);
        if (!attribute) return;
        const name = attribute.slice("attribute.".length);
        if (value.trim()) target.setAttribute(name, value.trim());
        else target.removeAttribute(name);
        prop = attribute;
      }
      else if (prop.startsWith("style.")) {
        const styleProperty = normalizeCmsDomStyle(prop, value);
        if (!styleProperty) return;
        target.style.setProperty(styleProperty.slice(6), value);
        prop = styleProperty;
      } else return;
      const block = target.closest<HTMLElement>("[data-cms-block-id]");
      window.parent.postMessage({ source: "cms-builder-dom-mutation", id: target.dataset.cmsId, blockId: block?.dataset.cmsBlockId ?? null, visualPath: target.dataset.cmsVisualPath, prop, value }, parentOrigin);
      sendTarget("cms-builder", target);
    };

    const onBuilderSelect = (event: MessageEvent<{ source?: string; id?: string | null; selectionEpoch?: number }>) => {
      if (
        event.source !== window.parent ||
        event.origin !== parentOrigin ||
        event.data?.source !== "cms-builder-select"
      ) return;
      const id = event.data.id;
      if (event.data.selectionEpoch !== undefined) {
        selectionEpochRef.current = Math.max(
          selectionEpochRef.current,
          event.data.selectionEpoch,
        );
      }
      const target = id
        ? Array.from(document.querySelectorAll<HTMLElement>("[data-cms-id]"))
            .find((node) => node.dataset.cmsId === id) ?? null
        : null;
      const previousTarget = selectedTargetRef.current;
      if (previousTarget && previousTarget !== target) {
        previousTarget.dataset.selected = "false";
        if (previousTarget.dataset.cmsEditableText === "true") {
          previousTarget.contentEditable = "false";
          delete previousTarget.dataset.cmsEditableText;
        }
      }
      document.querySelectorAll<HTMLElement>("[data-cms-id]").forEach((node) => {
        node.dataset.selected = node === target ? "true" : "false";
      });
      selectedTargetRef.current = target;
      paintSelectionOverlay(target);
      // A parent-initiated clear is already authoritative. Do not echo the
      // null selection back through postMessage; doing so can race the
      // parent's state update and reopen the inspector while it is closing.
      if (target) sendTarget("cms-builder", target);
    };

    const onPointerOver = (event: PointerEvent) => {
      const target = getCmsTarget(event.target);
      const related = event.relatedTarget;
      if (target && related instanceof Node && target.contains(related)) return;
      sendTarget("cms-builder-hover", target);
    };

    const onPointerOut = (event: PointerEvent) => {
      const target = getCmsTarget(event.target);
      const related = event.relatedTarget;
      if (target && related instanceof Node && target.contains(related)) return;
      if (!getCmsTarget(related)) sendTarget("cms-builder-hover", null);
    };

    const onInput = (event: Event) => {
      const target = getCmsTarget(event.target);
      if (!target || target.children.length > 0 || target !== selectedTargetRef.current) return;
      const block = target.closest<HTMLElement>("[data-cms-block-id]");
      window.parent.postMessage({
        source: "cms-builder-dom-mutation",
        id: target.dataset.cmsId,
        blockId: block?.dataset.cmsBlockId ?? null,
        visualPath: target.dataset.cmsVisualPath,
        prop: "textContent",
        value: target.textContent ?? "",
      }, parentOrigin);
    };

    const onClick = (event: MouseEvent) => {
      const target = getCmsTarget(event.target);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      document.querySelectorAll<HTMLElement>("[data-cms-id]").forEach((node) => {
        node.dataset.selected = node === target ? "true" : "false";
      });
      if (target.children.length === 0 && !["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        target.contentEditable = "true";
        target.dataset.cmsEditableText = "true";
      }
      paintSelectionOverlay(target);
      sendTarget("cms-builder", target);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !selectedTargetRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      document.querySelectorAll<HTMLElement>("[data-cms-id]").forEach((node) => {
        node.dataset.selected = "false";
      });
      paintSelectionOverlay(null);
      sendTarget("cms-builder", null);
    };

    const onDragOver = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("application/x-uvs-component")) event.preventDefault();
    };

    const onDrop = (event: DragEvent) => {
      const componentId = event.dataTransfer?.getData("application/x-uvs-component");
      const target = getCmsTarget(event.target);
      if (!componentId || !target) return;
      event.preventDefault();
      const slot = target.closest<HTMLElement>("[data-cms-slot]")?.dataset.cmsSlot;
      window.parent.postMessage({
        source: "cms-builder-dom-drop",
        parentId: slot ? `slot:${slot}` : target.dataset.cmsId,
        index: target.parentElement ? Array.prototype.indexOf.call(target.parentElement.children, target) : 0,
        componentId,
      }, parentOrigin);
    };

    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("dragover", onDragOver, true);
    document.addEventListener("drop", onDrop, true);
    window.addEventListener("message", onMutation);
    window.addEventListener("message", onBuilderSelect);
    const refreshSelected = () => {
      if (selectionRefreshFrameRef.current !== null) return;
      selectionRefreshFrameRef.current = window.requestAnimationFrame(() => {
        selectionRefreshFrameRef.current = null;
        const target = selectedTargetRef.current;
        if (target) {
          paintSelectionOverlay(target);
          sendTarget("cms-builder-refresh", target);
        }
      });
    };
    window.addEventListener("scroll", refreshSelected, true);
    window.addEventListener("resize", refreshSelected);
    return () => {
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("dragover", onDragOver, true);
      document.removeEventListener("drop", onDrop, true);
      window.removeEventListener("message", onMutation);
      window.removeEventListener("message", onBuilderSelect);
      window.removeEventListener("scroll", refreshSelected, true);
      window.removeEventListener("resize", refreshSelected);
      if (selectionRefreshFrameRef.current !== null) {
        window.cancelAnimationFrame(selectionRefreshFrameRef.current);
        selectionRefreshFrameRef.current = null;
      }
      observer.disconnect();
      selectionOverlay?.remove();
      document.querySelectorAll<HTMLElement>("[data-cms-editable-text]").forEach((node) => {
        node.contentEditable = "false";
        delete node.dataset.cmsEditableText;
      });
      delete document.body.dataset.uvsEditor;
      selectedTargetRef.current = null;
    };
  }, [selectionMode]);

  useEffect(() => {
    if (!home.domOverrides) return;
    const applyOverride = (node: HTMLElement, overrides: Record<string, unknown>) => {
      for (const [prop, value] of Object.entries(overrides)) {
        if (typeof value !== "string") continue;
        if (prop === "textContent" && node.children.length === 0) node.textContent = value;
        else if (prop === "href" && node instanceof HTMLAnchorElement) node.href = value;
        else if (prop === "src" && node instanceof HTMLImageElement) node.src = value;
        else if (prop.startsWith("attribute.")) {
          const attribute = normalizeCmsDomAttribute(prop, value);
          if (!attribute) continue;
          const name = attribute.slice("attribute.".length);
          if (value.trim()) node.setAttribute(name, value.trim());
          else node.removeAttribute(name);
        }
        else if (prop.startsWith("style.")) {
          const styleProperty = normalizeCmsDomStyle(prop, value);
          if (styleProperty) node.style.setProperty(styleProperty.slice(6), value);
        }
      }
    };
    for (const [id, overrides] of Object.entries(home.domOverrides)) {
      const node = Array.from(
        document.querySelectorAll<HTMLElement>("[data-cms-id]"),
      ).find((candidate) => candidate.dataset.cmsId === id);
      if (node) applyOverride(node, overrides);
    }
    for (const owner of Array.from(document.querySelectorAll<HTMLElement>('[data-cms-block-type="visual_primitive"]'))) {
      for (const node of Array.from(owner.querySelectorAll<HTMLElement>("*:not(script):not(style)"))) {
        const path: number[] = [];
        let current: Element | null = node;
        while (current && current !== owner) {
          path.unshift(Array.prototype.indexOf.call(current.parentElement?.children ?? [], current));
          current = current.parentElement;
        }
        const overrides = home.domOverrides[`__visual_path:${path.join("-")}`];
        if (overrides) applyOverride(node, overrides);
      }
    }
  }, [home.domOverrides]);

  const heroStyle = home.hero.style;
  const heroLeadTone = heroLeadToneClass(heroStyle.textTone);
  const heroHeadlineTone = heroHeadlineToneClass(heroStyle.textTone);
  const heroLeadWidth = heroLeadWidthClass(heroStyle.contentWidth);
  const displayProducts = [...products].sort(
    (left, right) => Number(!hasProductImage(left)) - Number(!hasProductImage(right)),
  );
  const marketingProducts = displayProducts.filter(hasProductImage);
  const bestSeller =
    products.find((product) => product.isBestSeller && hasProductImage(product)) ??
    marketingProducts[0] ??
    products.find((product) => product.isBestSeller) ??
    products[0];
  const bestSellerVariant = bestSeller?.variants.find(isVariantSellable);
  const bestSellerPrice = bestSellerVariant?.price;

  function checkoutBestSeller() {
    if (!bestSeller || !bestSellerVariant || !clientReady) return;
    const thumbnail = bestSeller.images.find((image) => image.imageUrl?.trim())?.imageUrl;
    addCartLine({
      variantId: bestSellerVariant.id,
      quantity: 1,
      slug: bestSeller.slug,
      name: bestSeller.name,
      sku: bestSellerVariant.sku,
      type: bestSellerVariant.type,
      finish: bestSellerVariant.finish,
      price: bestSellerVariant.price,
      ...(bestSellerVariant.currencyCode ? { currencyCode: bestSellerVariant.currencyCode } : {}),
      ...(thumbnail ? { thumbnail } : {}),
      ...(getProductStarterKit(bestSeller).length
        ? { includedItems: getProductStarterKit(bestSeller) }
        : {}),
    });
    trackAddToCart({
      slug: bestSeller.slug,
      id: bestSeller.id,
      variantId: bestSellerVariant.id,
      price: bestSellerVariant.price,
      quantity: 1,
      name: bestSeller.name,
      currencyCode: bestSellerVariant.currencyCode,
    });
    router.push("/checkout");
  }

  useLayoutEffect(() => {
    if (!rootRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ease = "power3.out";
    const ctx = gsap.context(() => {
      const heroTl = gsap.timeline({ defaults: { duration: 0.8, ease } });
      if (ctaRef.current) {
        heroTl.from(
          ctaRef.current,
          { y: 30, duration: 0.8, ease },
          "-=0.55",
        );
      }
      if (partnersRef.current) {
        heroTl.from(
          partnersRef.current,
          { y: 24, duration: 0.75, ease },
          "-=0.48",
        );
      }

      if (latestHeaderRef.current) {
        gsap.from(latestHeaderRef.current.children, {
          scrollTrigger: {
            trigger: latestHeaderRef.current,
            start: "top 85%",
            toggleActions: "play none none none",
          },
          y: 36,
          opacity: 0,
          duration: 0.75,
          stagger: 0.12,
          ease,
        });
      }

      batchScrollRevealChildren(
        gsap,
        ScrollTrigger,
        productsGridRef.current,
        "[data-home-product]",
        {
          ease,
          y: 50,
          duration: 0.72,
          stagger: 0.12,
          start: "top 82%",
        },
      );

    }, rootRef);

    return () => {
      ctx.revert();
    };
  }, [products.length, home.hero.line1]);

  return (
    <div
      ref={rootRef}
      data-cms-visual-block-count={visualBlocks.length}
    >
      <section
        data-cms-id="home-hero"
        data-uvs-id="home-hero"
        data-cms-label="Hero"
        style={sectionStyle(home.hero.layout)}
        className="relative w-full overflow-hidden bg-transparent storefront-section-x py-10 sm:py-14 md:py-16 lg:py-20"
      >
        <div className="relative z-10 mx-auto w-full max-w-[1600px]">
          <div className="grid grid-cols-1 overflow-hidden rounded-3xl bg-surface shadow-[0_16px_28px_-18px_rgba(15,23,42,0.55)] lg:grid-cols-[minmax(13rem,0.8fr)_minmax(0,1.45fr)_minmax(13rem,0.8fr)]">
            <div className="h-full min-h-0">
              <HomeHeroProductCard product={bestSeller} />
            </div>
            <div className="flex items-start px-6 py-8 sm:px-10 lg:px-12 lg:py-10">
              <HomeHeroLead
                title="YOUR MUSIC JOURNEY START HERE"
                lead="Venus Electric Accoustic Guitar - Play more, dream bigger."
                leadClassName={`max-w-full ${heroLeadWidth} font-body text-base leading-relaxed ${heroLeadTone} sm:text-lg`}
                titleClassName={heroHeadlineTone}
                ctaLabel="Order Now"
                price={bestSellerPrice ?? 2991}
                includedItems={bestSeller ? getProductStarterKit(bestSeller) : []}
                disabled={!bestSeller || !bestSellerVariant || !clientReady}
                onCta={checkoutBestSeller}
                ctaRef={ctaRef}
              />
            </div>
            <HomeHeroHighlights product={bestSeller} />
          </div>

          <div
            ref={partnersRef}
            className="mt-10 sm:mt-12"
          >
            <div className="mb-3 flex flex-col gap-1">
              <span data-cms-id="home-hero-eyebrow" data-uvs-id="home-hero-eyebrow" data-cms-label="Eyebrow" className="font-headline text-[0.7rem] font-bold uppercase tracking-[0.3em] text-on-surface-variant">
                Official brand partners
              </span>
            </div>
            <ul
              data-cms-id="home-hero-partners"
              data-uvs-id="home-hero-partners"
              data-cms-label="Partner marquee"
              className="storefront-marquee storefront-marquee-track group relative flex min-w-max overflow-hidden py-2 motion-safe:animate-[partner-marquee_36s_linear_infinite] motion-reduce:animate-none [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)] group-focus-within:[animation-play-state:paused]"
              aria-label="Official brand and logistics partners"
            >
              {[0, 1].map((copyIndex) => (
                  <li
                    key={copyIndex}
                    className={`storefront-marquee-copy flex shrink-0 gap-8 ${copyIndex === 1 ? "storefront-marquee-copy-secondary" : ""}`}
                    aria-hidden={copyIndex === 1 || undefined}
                  >
                    {PARTNERS.map((partner) => (
                      <a
                        key={`${partner.name}-${copyIndex}`}
                        href={partner.href}
                        target="_blank"
                        rel="noreferrer noopener"
                        aria-hidden={copyIndex === 1 || undefined}
                        tabIndex={copyIndex === 1 ? -1 : undefined}
                        className="storefront-marquee-item flex h-16 w-40 shrink-0 items-center justify-center px-3 opacity-70 focus-visible:outline-2 focus-visible:outline-primary"
                        aria-label={`Visit ${partner.name} official site`}
                      >
                        <span className="sr-only">{partner.name}</span>
                        <Image
                          src={encodeURI(partner.logo)}
                          alt=""
                          width={160}
                          height={56}
                          sizes="160px"
                          className={`h-12 w-full object-contain object-center ${partner.logoClass ?? ""}`}
                        />
                      </a>
                    ))}
                  </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section
        data-cms-id="home-latest"
        data-uvs-id="home-latest"
        data-cms-label="Latest products"
        style={sectionStyle(home.sectionLayout?.latest)}
        className="scroll-mt-[5.5rem] bg-transparent py-14 sm:py-16 md:py-24 storefront-section-x"
      >
        <div className="mx-auto max-w-[1600px]">
          <div
            ref={latestHeaderRef}
          data-cms-id="home-latest-header"
          data-uvs-id="home-latest-header"
            data-cms-label="Section heading"
            className="mb-10 flex flex-col items-baseline justify-between gap-4 sm:mb-12 md:mb-16 md:flex-row"
          >
            <h2 className="font-headline text-3xl font-extrabold tracking-tighter sm:text-4xl">
              {home.latestSection.title}
            </h2>
            <div className="mx-8 hidden h-0.5 flex-grow bg-outline-variant opacity-20 md:block" />
            <Link
              href="/shop"
              className="font-medium text-primary transition-[text-decoration-color] hover:underline"
            >
              {home.latestSection.viewAllLabel}
            </Link>
          </div>
          {displayProducts.length === 0 ? (
            <div className="mx-auto max-w-2xl space-y-4 py-12 text-center sm:py-16">
              <p className="font-medium text-on-surface">No published products are available from the live catalog.</p>
              <p className="text-sm leading-relaxed text-on-surface-variant">
                Products appear here when the connected catalog makes them available and they pass the published, sellable catalog checks. Browse the{" "}
                <Link href="/shop" className="font-medium text-primary underline-offset-4 hover:underline">
                  shop catalog
                </Link>
                . If you expect products here, verify the connected catalog, product
                visibility, and the catalog refresh status in admin.
              </p>
            </div>
          ) : (
            <div
              ref={productsGridRef}
            data-cms-id="home-latest-products"
            data-uvs-id="home-latest-products"
              data-cms-label="Product grid"
              className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-16 lg:grid-cols-4"
            >
              {displayProducts.map((product, index) => (
                <div key={product.id} data-home-product>
                  <CatalogProductCard product={product} priority={index === 0} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {visualBlocks.map((block) => {
        const markup = sanitizeCmsHtml(String(block.props.markup ?? ""));
        if (!markup.trim()) return null;
        const overrides = block.props.domOverrides && typeof block.props.domOverrides === "object"
          ? block.props.domOverrides as Record<string, Record<string, unknown>>
          : {};
        const content = typeof overrides[block.id]?.innerHTML === "string"
          ? sanitizeCmsHtml(String(overrides[block.id].innerHTML))
          : sanitizeCmsHtml(markup);
        return (
          <section
            key={block.id}
            data-cms-id={block.id}
            data-uvs-id={block.id}
            data-cms-label={String(block.props.sourceName ?? block.props.sourceType ?? "VisualEditor component")}
            data-cms-block-id={block.id}
            data-cms-block-type="visual_primitive"
            data-cms-source-type={String(block.props.sourceType ?? "")}
            className="storefront-section-x"
            dangerouslySetInnerHTML={{ __html: content }}
          />
        );
      })}

    </div>
  );
}
