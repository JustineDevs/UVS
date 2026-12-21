"use client";

import type { CmsAbExperimentRow } from "@universal-music-store/platform-data";
import { pickCmsAbVariantId } from "@/lib/platform/cms-experiment-pick";
import { useEffect } from "react";

function applyVariant(experiment: CmsAbExperimentRow, variantId: string): void {
  const targetPage = experiment.target_page_slug?.trim();
  if (targetPage && window.location.pathname !== `/p/${targetPage}`) return;
  const variants = Array.isArray(experiment.variants) ? experiment.variants : [];
  const variant = variants.find((value) => value && typeof value === "object" && (value as { id?: unknown }).id === variantId);
  if (!variant || typeof variant !== "object" || Array.isArray(variant)) return;
  const value = variant as { componentId?: unknown; props?: unknown; styleTokens?: unknown };
  const componentKey = typeof experiment.target_component_key === "string" && experiment.target_component_key
    ? experiment.target_component_key
    : typeof value.componentId === "string" ? value.componentId : null;
  if (!componentKey) return;
  const root = Array.from(document.querySelectorAll<HTMLElement>("[data-cms-component-id]"))
    .find((node) => node.dataset.cmsComponentId === componentKey);
  if (!root) return;
  root.dataset.cmsExperiment = experiment.experiment_key;
  root.dataset.cmsExperimentVariant = variantId;
  if (value.props && typeof value.props === "object" && !Array.isArray(value.props)) {
    for (const [key, raw] of Object.entries(value.props)) {
      if (typeof raw !== "string" && typeof raw !== "number" && typeof raw !== "boolean") continue;
      const target = root.querySelector<HTMLElement>(`[data-cms-prop="${CSS.escape(key)}"]`);
      if (!target) continue;
      if (target instanceof HTMLImageElement && key.toLowerCase().includes("image")) target.src = String(raw);
      else if (target instanceof HTMLAnchorElement && key.toLowerCase().includes("url")) target.href = String(raw);
      else target.textContent = String(raw);
    }
  }
  if (value.styleTokens && typeof value.styleTokens === "object" && !Array.isArray(value.styleTokens)) {
    for (const [key, raw] of Object.entries(value.styleTokens)) {
      if (/^--[a-z0-9-]+$/i.test(key) && typeof raw === "string" && raw.length <= 200) root.style.setProperty(key, raw);
    }
  }
}

export function CmsExperimentAssigner({ experiments }: { experiments: CmsAbExperimentRow[] }) {
  useEffect(() => {
    if (!experiments.length || typeof document === "undefined") return;
    const maxAge = 60 * 60 * 24 * 30;
    for (const e of experiments) {
      const cookieName = `cms_ab_${e.experiment_key}`;
      if (document.cookie.split("; ").some((c) => c.startsWith(`${cookieName}=`))) continue;
      const variant = pickCmsAbVariantId(e.variants);
      document.cookie = `${cookieName}=${encodeURIComponent(variant)}; path=/; max-age=${maxAge}; samesite=lax`;
      void fetch("/api/cms/experiments/impression", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          experiment_key: e.experiment_key,
          variant_id: variant,
        }),
        keepalive: true,
      }).catch(() => {});
      applyVariant(e, variant);
    }
    for (const e of experiments) {
      const cookieName = `cms_ab_${e.experiment_key}`;
      const value = document.cookie.split("; ").find((c) => c.startsWith(`${cookieName}=`))?.split("=")[1];
      if (value) applyVariant(e, decodeURIComponent(value));
    }
  }, [experiments]);
  return null;
}
