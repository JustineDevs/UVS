/**
 * Storefront product metadata keys aligned with the source product projection.
 */

export type CatalogProductMetadataFields = {
  /** Canonical private-media references; URLs remain a compatibility projection. */
  mediaIds: string[];
  brand: string | null;
  videoUrl: string | null;
  /** Extra carousel video URLs (one per line); stored as metadata `gallery_video_urls`. */
  galleryVideoUrlsText: string;
  weightKg: number | null;
  dimensionsLabel: string | null;
  material: string | null;
  lifestyleImageUrl: string | null;
  seoDescription: string | null;
  /** Comma- or newline-separated product handles. */
  relatedHandlesText: string;
  /** JSON array string for hotspots, same shape as storefront parser. */
  hotspotsJson: string;
  guitarSpecsJson: string;
  audioDemosJson: string;
  trustContentJson: string;
};

export const EMPTY_CATALOG_METADATA_FIELDS: CatalogProductMetadataFields = {
  mediaIds: [],
  brand: null,
  videoUrl: null,
  galleryVideoUrlsText: "",
  weightKg: null,
  dimensionsLabel: null,
  material: null,
  lifestyleImageUrl: null,
  seoDescription: null,
  relatedHandlesText: "",
  hotspotsJson: "",
  guitarSpecsJson: "",
  audioDemosJson: "",
  trustContentJson: "",
};

/**
 * Builds a storefront metadata patch. Omits keys when value is empty (removes from merged object).
 */
export function buildStorefrontMetadataPatch(
  fields: CatalogProductMetadataFields,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  const mediaIds = fields.mediaIds.flatMap((id) => {
    const trimmed = id.trim();
    return trimmed ? [trimmed] : [];
  });
  if (mediaIds.length > 0) out.media_ids = [...new Set(mediaIds)];

  const setStr = (key: string, val: string | null) => {
    if (val != null && val.trim()) out[key] = val.trim();
  };

  setStr("brand", fields.brand);
  setStr("video_url", fields.videoUrl);
  const extraVideos = parseGalleryVideoUrlsInput(fields.galleryVideoUrlsText);
  if (extraVideos.length > 0) {
    out.gallery_video_urls = extraVideos;
  }
  if (fields.weightKg != null && Number.isFinite(fields.weightKg)) {
    out.weight_kg = fields.weightKg;
  }
  if (fields.guitarSpecsJson.trim()) {
    out.guitar_specs_json = fields.guitarSpecsJson.trim();
  }
  if (fields.audioDemosJson.trim()) {
    out.audio_demos_json = fields.audioDemosJson.trim();
  }
  if (fields.trustContentJson.trim()) {
    out.trust_content_json = fields.trustContentJson.trim();
  }
  setStr("dimensions_label", fields.dimensionsLabel);
  setStr("material", fields.material);
  setStr("lifestyle_image_url", fields.lifestyleImageUrl);
  setStr("seo_description", fields.seoDescription);

  const handles = parseRelatedHandlesInput(fields.relatedHandlesText);
  if (handles.length > 0) {
    out.related_handles = handles;
  }

  const hotspots = parseHotspotsJsonInput(fields.hotspotsJson);
  if (hotspots !== null) {
    if (hotspots.length === 0) {
      out.hotspots = [];
    } else {
      out.hotspots = hotspots;
    }
  }

  return out;
}

function parseRelatedHandlesInput(text: string): string[] {
  const t = text.trim();
  if (!t) return [];
  if (t.includes(",")) {
    return t
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return t
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** One URL per line (or comma-separated) for extra carousel videos. */
function parseGalleryVideoUrlsInput(text: string): string[] {
  const t = text.trim();
  if (!t) return [];
  if (t.includes(",")) {
    return t
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return t
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

type HotspotRow = {
  xPct?: number;
  yPct?: number;
  x?: number;
  y?: number;
  productSlug?: string;
  slug?: string;
  label?: string;
};

function parseHotspotsJsonInput(
  json: string,
): unknown[] | null {
  const t = json.trim();
  if (!t) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(t) as unknown;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const cleaned: unknown[] = [];
  for (const row of parsed) {
    if (!row || typeof row !== "object") continue;
    const o = row as HotspotRow;
    const x = o.xPct ?? o.x;
    const y = o.yPct ?? o.y;
    const slug = o.productSlug ?? o.slug;
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      typeof slug !== "string" ||
      !slug.trim()
    ) {
      continue;
    }
    const item: Record<string, unknown> = {
      xPct: Math.min(100, Math.max(0, x)),
      yPct: Math.min(100, Math.max(0, y)),
      productSlug: slug.trim(),
    };
    if (typeof o.label === "string" && o.label.trim()) {
      item.label = o.label.trim();
    }
    cleaned.push(item);
  }
  return cleaned;
}

/**
 * Merge storefront metadata: clear empty keys, then apply the storefront metadata patch.
 */
export function mergeStorefrontProductMetadata(
  existing: Record<string, unknown> | null | undefined,
  fields: CatalogProductMetadataFields,
): Record<string, unknown> {
  const merged = { ...(existing ?? {}) } as Record<string, unknown>;
  for (const key of metadataKeysToClear(fields)) {
    delete merged[key];
  }
  const patch = buildStorefrontMetadataPatch(fields);
  Object.assign(merged, patch);
  return merged;
}

function metadataKeysToClear(
  fields: CatalogProductMetadataFields,
): string[] {
  const clear: string[] = [];
  if (!fields.brand?.trim()) clear.push("brand");
  if (!fields.videoUrl?.trim()) clear.push("video_url");
  if (!parseGalleryVideoUrlsInput(fields.galleryVideoUrlsText).length) {
    clear.push("gallery_video_urls");
  }
  if (fields.weightKg == null || !Number.isFinite(fields.weightKg)) {
    clear.push("weight_kg");
  }
  if (!fields.dimensionsLabel?.trim()) clear.push("dimensions_label");
  if (!fields.material?.trim()) clear.push("material");
  if (!fields.lifestyleImageUrl?.trim()) clear.push("lifestyle_image_url");
  if (!fields.seoDescription?.trim()) clear.push("seo_description");
  if (!parseRelatedHandlesInput(fields.relatedHandlesText).length) {
    clear.push("related_handles");
  }
  const hs = parseHotspotsJsonInput(fields.hotspotsJson);
  if (hs === null || hs.length === 0) {
    clear.push("hotspots");
    clear.push("image_hotspots");
  }
  if (!fields.guitarSpecsJson.trim()) clear.push("guitar_specs_json");
  if (!fields.audioDemosJson.trim()) clear.push("audio_demos_json");
  if (!fields.trustContentJson.trim()) clear.push("trust_content_json");
  if (fields.mediaIds.length === 0) clear.push("media_ids");
  return clear;
}
