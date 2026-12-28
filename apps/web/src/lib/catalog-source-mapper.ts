import type {
  GuitarProductSpecs,
  Product,
  ProductAudioDemo,
  ProductTrustContent,
  ProductGallerySlide,
  ProductImage,
  ProductImageHotspot,
  ProductVariant,
} from "@universal-music-store/types";

import { catalogMinorToMajor } from "./catalog-money";
import { normalizeCurrencyCode } from "./catalog-money";
import { isKnownUnavailableExternalImage } from "./image-helpers";
import { urlLooksLikeRasterImage } from "./product-media";

type SourceOptionRow = {
  id?: string;
  value?: string;
  option?: { id?: string; title?: string } | null;
};

type SourceVariantRaw = {
  id?: string;
  sku?: string | null;
  barcode?: string | null;
  manage_inventory?: boolean | null;
  inventory_quantity?: number | string | null;
  calculated_price?: {
    calculated_amount?: number | null;
    original_amount?: number | null;
    currency_code?: string | null;
  } | null;
  prices?: Array<{
    amount?: number | string | null;
    currency_code?: string | null;
    price_minor_unit_scale?: number | null;
  }> | null;
  metadata?: Record<string, unknown> | null;
  options?: SourceOptionRow[] | null;
};

type SourceProductRaw = {
  id?: string;
  title?: string;
  handle?: string;
  description?: string | null;
  thumbnail?: string | null;
  status?: string;
  created_at?: string | null;
  metadata?: Record<string, unknown> | null;
  images?: Array<{
    id?: string;
    url?: string;
    alt?: string | null;
    alt_text?: string | null;
  } | null> | null;
  categories?: Array<{
    id?: string;
    name?: string;
    handle?: string;
  } | null> | null;
  variants?: SourceVariantRaw[] | null;
};

function strMeta(
  meta: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const sources = [
    meta,
    meta?.product && typeof meta.product === "object" && !Array.isArray(meta.product)
      ? (meta.product as Record<string, unknown>)
      : null,
  ];
  for (const source of sources) {
    const value = source?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function sourceAttributes(
  meta: Record<string, unknown> | null | undefined,
): Array<{ name: string; value: string }> {
  const nested = meta?.product;
  const raw = meta?.attributes ?? meta?.product_attributes ??
    (nested && typeof nested === "object" && !Array.isArray(nested)
      ? (nested as Record<string, unknown>).product_attributes
      : undefined);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    const name = row.name ?? row.key ?? row.label ?? row.attribute_name;
    const rawValue = row.value ?? row.val ?? row.attribute_value ?? row.values;
    const value = Array.isArray(rawValue)
      ? rawValue.filter((item): item is string => typeof item === "string").join(", ")
      : rawValue;
    if (typeof name !== "string" || typeof value !== "string" || !name.trim() || !value.trim()) return [];
    return [{ name: name.trim(), value: value.trim() }];
  });
}

function sourceTags(
  meta: Record<string, unknown> | null | undefined,
): string[] {
  const nested = meta?.product;
  const raw = meta?.tags ?? meta?.keywords ?? meta?.product_tags ?? meta?.keyword ??
    (nested && typeof nested === "object" && !Array.isArray(nested)
      ? (nested as Record<string, unknown>).tags ??
        (nested as Record<string, unknown>).keywords ??
        (nested as Record<string, unknown>).product_tags ??
        (nested as Record<string, unknown>).keyword
      : undefined);
  const values = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[,;\n]/u)
      : [];
  return [...new Set(values
    .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
    .map((item) => item.trim()))];
}

function sourceBestSeller(meta: Record<string, unknown> | null | undefined, attributes: Array<{ name: string; value: string }>): boolean {
  const direct = meta?.best_seller ?? meta?.bestSeller ?? meta?.is_best_seller ?? meta?.isBestSeller;
  if (direct === true || (typeof direct === "string" && ["true", "1", "yes"].includes(direct.trim().toLowerCase()))) return true;
  return attributes.some(({ name, value }) =>
    ["best_seller", "bestseller", "featured", "homepage_featured"].includes(name.trim().toLowerCase().replace(/\s+/g, "_")) &&
    ["true", "1", "yes", "best seller", "bestseller", "featured"].includes(value.trim().toLowerCase()),
  );
}

function numMeta(
  meta: Record<string, unknown> | null | undefined,
  key: string,
): number | null {
  const v = meta?.[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function parseHotspots(
  meta: Record<string, unknown> | null | undefined,
): ProductImageHotspot[] {
  const raw = meta?.hotspots ?? meta?.image_hotspots;
  let arr: unknown[] = [];
  if (raw == null) return [];
  if (typeof raw === "string") {
    try {
      const p = JSON.parse(raw) as unknown;
      arr = Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  } else if (Array.isArray(raw)) {
    arr = raw;
  }
  const out: ProductImageHotspot[] = [];
  for (const row of arr) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const x = numMeta(o, "xPct") ?? numMeta(o, "x");
    const y = numMeta(o, "yPct") ?? numMeta(o, "y");
    const slug =
      typeof o.productSlug === "string"
        ? o.productSlug
        : typeof o.slug === "string"
          ? o.slug
          : "";
    if (x == null || y == null || !slug.trim()) continue;
    const label = typeof o.label === "string" ? o.label : undefined;
    out.push({
      xPct: Math.min(100, Math.max(0, x)),
      yPct: Math.min(100, Math.max(0, y)),
      productSlug: slug.trim(),
      label,
    });
  }
  return out;
}

function parseRelatedHandles(
  meta: Record<string, unknown> | null | undefined,
): string[] {
  const raw = meta?.related_handles ?? meta?.relatedHandles;
  if (raw == null) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .map((x) => x.trim());
  }
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t) return [];
    if (t.startsWith("[")) {
      try {
        const p = JSON.parse(t) as unknown;
        if (Array.isArray(p)) {
          return p
            .filter(
              (x): x is string => typeof x === "string" && x.trim().length > 0,
            )
            .map((x) => x.trim());
        }
      } catch {
        return [];
      }
    }
    return t
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function brandFromMetadata(
  meta: Record<string, unknown> | null | undefined,
): string | null {
  return (
    strMeta(meta, "brand") ??
    strMeta(meta, "brand_name") ??
    strMeta(meta, "legacy_brand")
  );
}

function metaValueByKeys(
  meta: Record<string, unknown> | null | undefined,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = strMeta(meta, key);
    if (value) return value;
  }
  return null;
}

function parseGalleryVideoUrls(
  meta: Record<string, unknown> | null | undefined,
): string[] {
  const raw = meta?.gallery_video_urls;
  if (Array.isArray(raw)) {
    return raw
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .map((s) => s.trim());
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const p = JSON.parse(raw) as unknown;
      if (Array.isArray(p)) {
        return p
          .filter(
            (x): x is string => typeof x === "string" && x.trim().length > 0,
          )
          .map((s) => s.trim());
      }
    } catch {
      return [];
    }
  }
  return [];
}

function parseGuitarSpecs(
  meta: Record<string, unknown> | null | undefined,
): GuitarProductSpecs | null {
  const raw = meta?.guitar_specs_json ?? meta?.guitarSpecsJson;
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    return value as GuitarProductSpecs;
  } catch {
    return null;
  }
}

function parseAudioDemos(
  meta: Record<string, unknown> | null | undefined,
): ProductAudioDemo[] {
  const raw = meta?.audio_demos_json ?? meta?.audioDemosJson;
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value
      .filter((item): item is ProductAudioDemo => {
        if (!item || typeof item !== "object" || Array.isArray(item))
          return false;
        const row = item as Record<string, unknown>;
        return (
          typeof row.url === "string" &&
          row.url.trim().length > 0 &&
          typeof row.title === "string" &&
          row.title.trim().length > 0
        );
      })
      .map((item) => ({
        url: item.url.trim(),
        title: item.title.trim(),
        ...(item.description?.trim()
          ? { description: item.description.trim() }
          : {}),
        ...(typeof item.durationSeconds === "number" &&
        Number.isFinite(item.durationSeconds)
          ? { durationSeconds: item.durationSeconds }
          : {}),
      }));
  } catch {
    return [];
  }
}

function parseTrustContent(
  meta: Record<string, unknown> | null | undefined,
): ProductTrustContent | null {
  const parseList = (value: unknown): string[] => {
    if (Array.isArray(value)) {
      return [...new Set(value
        .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
        .map((item) => item.trim()))];
    }
    if (typeof value !== "string" || !value.trim()) return [];
    const normalized = value.trim();
    if (normalized.startsWith("[")) {
      try {
        return parseList(JSON.parse(normalized));
      } catch {
        return [];
      }
    }
    return normalized.split(",").map((item) => item.trim()).filter(Boolean);
  };
  const raw = meta?.trust_content_json ?? meta?.trustContentJson;
  const directList = parseList(
    meta?.starter_kit ??
      meta?.starterKit ??
      meta?.included_accessories ??
      meta?.includedAccessories,
  );
  if (typeof raw !== "string" || !raw.trim()) {
    return directList.length ? { includedAccessories: directList } : null;
  }
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    const row = value as Record<string, unknown>;
    const text = (key: string): string | undefined => {
      const value = row[key];
      return typeof value === "string" && value.trim()
        ? value.trim()
        : undefined;
    };
    const list = parseList(row.includedAccessories);
    const effectiveList = list.length ? list : directList;
    const out: ProductTrustContent = {
      ...(text("warranty") ? { warranty: text("warranty") } : {}),
      ...(text("conditionGrade")
        ? { conditionGrade: text("conditionGrade") }
        : {}),
      ...(text("authenticity") ? { authenticity: text("authenticity") } : {}),
      ...(text("setupAndInspection")
        ? { setupAndInspection: text("setupAndInspection") }
        : {}),
      ...(effectiveList.length ? { includedAccessories: effectiveList } : {}),
      ...(text("shippingEligibility")
        ? { shippingEligibility: text("shippingEligibility") }
        : {}),
      ...(text("returnNotes") ? { returnNotes: text("returnNotes") } : {}),
    };
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

function buildGallerySlides(
  images: ProductImage[],
  videoUrl: string | null,
  galleryVideoUrls: string[],
): ProductGallerySlide[] {
  const slides: ProductGallerySlide[] = [];
  for (const img of images) {
    const u = img.imageUrl?.trim();
    if (u) {
      const altText = img.altText?.trim();
      slides.push({ kind: "image", url: u, ...(altText ? { altText } : {}) });
    }
  }
  const videos: string[] = [];
  const seenVideos = new Set<string>();
  if (videoUrl?.trim()) {
    videos.push(videoUrl.trim());
    seenVideos.add(videoUrl.trim());
  }
  for (const u of galleryVideoUrls) {
    const t = u.trim();
    if (!t) continue;
    if (!seenVideos.has(t)) {
      seenVideos.add(t);
      videos.push(t);
    }
  }
  for (const u of videos) {
    slides.push(
      urlLooksLikeRasterImage(u)
        ? { kind: "image", url: u }
        : { kind: "video", url: u },
    );
  }
  return slides;
}

function optionRowsToTypeFinish(rows: SourceOptionRow[] | null | undefined): {
  type: string;
  finish: string;
} {
  let type = "";
  let finish = "";
  for (const row of rows ?? []) {
    const title = (row.option?.title ?? "").toLowerCase();
    const val = String(row.value ?? "").trim();
    if (!val) continue;
    if (title.includes("type") || title.includes("model")) {
      type = val;
    } else if (
      title.includes("finish") ||
      title.includes("color") ||
      title.includes("colour")
    ) {
      finish = val;
    }
  }
  if (!type && !finish && rows?.length === 1) {
    type = String(rows[0]?.value ?? "").trim();
  }
  return { type, finish };
}

type InstrumentVariantAttributes = {
  pickupConfig: string;
  bodyWood: string;
  condition: string;
  skillLevel: string;
  shippingSpeed: string;
};

function optionRowsToInstrumentAttributes(
  rows: SourceOptionRow[] | null | undefined,
  meta: Record<string, unknown> | null | undefined,
): InstrumentVariantAttributes {
  const out: InstrumentVariantAttributes = {
    pickupConfig: "",
    bodyWood: "",
    condition: "",
    skillLevel: "",
    shippingSpeed: "",
  };
  for (const row of rows ?? []) {
    const title = (row.option?.title ?? "").toLowerCase();
    const val = String(row.value ?? "").trim();
    if (!val) continue;
    if (title.includes("pickup")) {
      out.pickupConfig = val;
    } else if (title.includes("body") && title.includes("wood")) {
      out.bodyWood = val;
    } else if (title.includes("condition")) {
      out.condition = val;
    } else if (title.includes("skill")) {
      out.skillLevel = val;
    } else if (title.includes("shipping") || title.includes("delivery")) {
      out.shippingSpeed = val;
    }
  }
  out.pickupConfig =
    out.pickupConfig ||
    metaValueByKeys(meta, ["pickup_config", "pickupConfig", "pickup"]) ||
    "";
  out.bodyWood =
    out.bodyWood ||
    metaValueByKeys(meta, ["body_wood", "bodyWood", "wood"]) ||
    "";
  out.condition =
    out.condition ||
    metaValueByKeys(meta, [
      "condition",
      "item_condition",
      "product_condition",
    ]) ||
    "";
  out.skillLevel =
    out.skillLevel ||
    metaValueByKeys(meta, ["skill_level", "skillLevel", "playing_level"]) ||
    "";
  out.shippingSpeed =
    out.shippingSpeed ||
    metaValueByKeys(meta, [
      "shipping_speed",
      "shippingSpeed",
      "delivery_speed",
    ]) ||
    "";
  return out;
}

function variantPriceMajor(v: SourceVariantRaw): number {
  const sourcePrice = v.prices?.[0];
  if (sourcePrice && sourcePrice.amount != null) {
    const amount = Number(sourcePrice.amount);
    if (Number.isFinite(amount)) return amount;
  }
  const amt = v.calculated_price?.calculated_amount;
  if (typeof amt !== "number" || !Number.isFinite(amt)) {
    return 0;
  }
  const currency = v.calculated_price?.currency_code ?? "PHP";
  return catalogMinorToMajor(amt, currency);
}

function variantCompareAtPriceMajor(v: SourceVariantRaw): number | null {
  const orig = v.calculated_price?.original_amount;
  const calc = v.calculated_price?.calculated_amount;
  if (typeof orig !== "number" || !Number.isFinite(orig)) return null;
  if (typeof calc === "number" && Number.isFinite(calc) && orig <= calc)
    return null;
  const currency = v.calculated_price?.currency_code ?? "PHP";
  return catalogMinorToMajor(orig, currency);
}

/** Store API: unlimited when `manage_inventory === false`; else need `inventory_quantity > 0`. */
export function sourceVariantRawIsSellable(v: SourceVariantRaw): boolean {
  if (v.manage_inventory === false) return true;
  const q = v.inventory_quantity;
  if (q === undefined) return true;
  if (q === null) return true;
  if (typeof q === "number" && Number.isFinite(q)) return q > 0;
  if (typeof q === "string" && q.trim() && Number.isFinite(Number(q))) return Number(q) > 0;
  if (v.manage_inventory === true) return false;
  return true;
}

/** True if the raw Store API product has at least one sellable variant (no full domain map). */
export function sourceProductRawHasSellableVariant(raw: {
  variants?: SourceVariantRaw[] | null;
}): boolean {
  return (raw.variants ?? []).some(
    (v) => v != null && sourceVariantRawIsSellable(v),
  );
}

function productWithSellableVariantsOnly(
  p: Product,
  preserveEmptyVariants = false,
): Product | null {
  const variants = p.variants.filter((x) => x.isActive);
  if (variants.length === 0) return preserveEmptyVariants ? { ...p, variants: [] } : null;
  if (variants.length === p.variants.length) return p;
  return { ...p, variants };
}

/** Map source catalog product JSON and drop variants (and products) with no sellable stock. */
export function catalogProductFromSourceRaw(
  raw: SourceProductRaw,
  options: { preserveEmptyVariants?: boolean } = {},
): Product | null {
  if (typeof raw.id !== "string" || !raw.id.trim()) return null;
  const canonicalRaw: SourceProductRaw & { id: string } = {
    ...raw,
    id: raw.id.trim(),
  };
  const p = mapSourceProductToProduct(canonicalRaw);
  return productWithSellableVariantsOnly(p, options.preserveEmptyVariants);
}

function mapSourceProductToProduct(
  raw: SourceProductRaw & { id: string },
): Product {
  const id = raw.id;
  const images: ProductImage[] = (raw.images ?? []).reduce<ProductImage[]>((matches, img, i) => {
    if (!img) return matches;
    const image = {
      id: img.id ?? `${id}-img-${i}`,
      productId: id,
      imageUrl: img.url ?? raw.thumbnail ?? "",
      sortOrder: i,
      altText:
        typeof (img.alt_text ?? img.alt) === "string" && (img.alt_text ?? img.alt)?.trim()
          ? (img.alt_text ?? img.alt)!.trim()
          : undefined,
    } satisfies ProductImage;
    if (!isKnownUnavailableExternalImage(image.imageUrl)) matches.push(image);
    return matches;
  }, []);

  if (images.length === 0 && raw.thumbnail) {
    if (!isKnownUnavailableExternalImage(raw.thumbnail)) {
      images.push({
        id: `${id}-thumb`,
        productId: id,
        imageUrl: raw.thumbnail,
        sortOrder: 0,
      });
    }
  }

  const variants: ProductVariant[] = (raw.variants ?? [])
    .filter((v): v is SourceVariantRaw => Boolean(v?.id))
    .map((v) => {
      const { type, finish } = optionRowsToTypeFinish(v.options ?? []);
      const attrs = optionRowsToInstrumentAttributes(
        v.options ?? [],
        { ...(raw.metadata ?? {}), ...(v.metadata ?? {}) },
      );
      const bc =
        typeof v.barcode === "string" && v.barcode.trim()
          ? v.barcode.trim()
          : null;
      const iq = v.inventory_quantity;
      const inventoryQuantity =
        (typeof iq === "number" && Number.isFinite(iq))
          ? iq
          : (typeof iq === "string" && iq.trim() && Number.isFinite(Number(iq)) ? Number(iq) : null);
      const manageInventory = v.manage_inventory !== false;
      const isActive = sourceVariantRawIsSellable(v);
      return {
        id: v.id as string,
        productId: id,
        sku: v.sku ?? (v.id as string),
        barcode: bc,
        type,
        finish,
        pickupConfig: attrs.pickupConfig,
        bodyWood: attrs.bodyWood,
        condition: attrs.condition,
        skillLevel: attrs.skillLevel,
        shippingSpeed: attrs.shippingSpeed,
        price: variantPriceMajor(v),
        currencyCode: normalizeCurrencyCode(
          v.prices?.[0]?.currency_code ?? v.calculated_price?.currency_code ?? "PHP",
        ),
        compareAtPrice: variantCompareAtPriceMajor(v),
        cost: null,
        manageInventory,
        inventoryQuantity,
        isActive,
      };
    });

  const categoryName =
    raw.categories?.find((c) => c?.name)?.name ??
    raw.categories?.find((c) => c?.handle)?.handle ??
    null;

  const meta = raw.metadata ?? null;
  const attributes = sourceAttributes(meta);
  const tags = sourceTags(meta);
  const brand = brandFromMetadata(meta);
  const videoUrl = strMeta(meta, "video_url");
  const weightKg = numMeta(meta, "weight_kg");
  const dimensionsLabel =
    strMeta(meta, "dimensions_label") ?? strMeta(meta, "dimensions_cm");
  const material = strMeta(meta, "material");
  const lifestyleImageUrl = strMeta(meta, "lifestyle_image_url");
  const hotspots = parseHotspots(meta);
  const relatedHandles = parseRelatedHandles(meta);
  const seoDescription = strMeta(meta, "seo_description");
  const galleryVideoUrlsExtra = parseGalleryVideoUrls(meta);
  const guitarSpecs = parseGuitarSpecs(meta);
  const audioDemos = parseAudioDemos(meta);
  const trustContent = parseTrustContent(meta);

  const createdAt =
    typeof raw.created_at === "string" && raw.created_at
      ? raw.created_at
      : null;

  const gallerySlides = buildGallerySlides(
    images,
    videoUrl,
    galleryVideoUrlsExtra,
  );

  return {
    id,
    slug: raw.handle ?? id,
    name: raw.title ?? raw.handle ?? "Product",
    description:
      raw.description ??
      strMeta(meta, "description") ??
      strMeta(meta, "note") ??
      strMeta(meta, "note_product") ??
      null,
    category: categoryName,
    status: raw.status ?? "published",
    brand,
    createdAt,
    images,
    gallerySlides,
    variants,
    videoUrl,
    weightKg,
    dimensionsLabel,
    material,
    lifestyleImageUrl,
    hotspots,
    relatedHandles,
    seoDescription,
    guitarSpecs,
    audioDemos,
    trustContent,
    attributes,
    tags,
    isBestSeller: sourceBestSeller(meta, attributes),
  };
}

export function minVariantPrice(p: Product): number {
  if (p.variants.length === 0) return 0;
  return Math.min(...p.variants.map((v) => v.price));
}
