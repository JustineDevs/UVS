// Shared domain types for the Webcake-backed storefront catalog.

export interface ProductImage {
  id: string;
  productId: string;
  imageUrl: string;
  sortOrder: number;
  /** Merchandiser-authored alt text; falls back to the product name in the PDP. */
  altText?: string;
}

/** Ordered hero media for PDP carousel (images plus videos from metadata). */
export type ProductGallerySlide =
  | { kind: "image"; url: string; altText?: string }
  | { kind: "video"; url: string };

export type GuitarProductSpecs = {
  instrumentType?: string;
  bodyShape?: string;
  bodyTop?: string;
  bodyBackAndSides?: string;
  bodyLengthMm?: number;
  bodyWidthMm?: number;
  bodyDepthMm?: number;
  cutaway?: string;
  bracing?: string;
  neckMaterial?: string;
  neckProfile?: string;
  trussRod?: string;
  scaleLengthMm?: number;
  nutWidthMm?: number;
  nutMaterial?: string;
  saddleMaterial?: string;
  fretCount?: number;
  fingerboardMaterial?: string;
  fingerboardRadius?: string;
  bridge?: string;
  tuners?: string;
  electronics?: string;
  pickupType?: string;
  preamp?: string;
  tuner?: string;
  battery?: string;
  controls?: string;
  strings?: string;
  stringCount?: number;
  countryOfOrigin?: string;
  caseIncluded?: boolean;
  setupIncluded?: boolean;
  warranty?: string;
  includedAccessories?: string[];
};

export type ProductAudioDemo = {
  url: string;
  title: string;
  description?: string;
  durationSeconds?: number;
};

export type ProductTrustContent = {
  warranty?: string;
  conditionGrade?: string;
  authenticity?: string;
  setupAndInspection?: string;
  includedAccessories?: string[];
  shippingEligibility?: string;
  returnNotes?: string;
};

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  barcode: string | null;
  type: string;
  finish: string;
  pickupConfig: string;
  bodyWood: string;
  condition: string;
  skillLevel: string;
  shippingSpeed: string;
  price: number;
  /** ISO currency code for the calculated price. */
  currencyCode?: string;
  compareAtPrice: number | null;
  cost: number | null;
  /** Commerce API `manage_inventory !== false` (undefined treated as tracked). */
  manageInventory: boolean;
  /** From Store API `+variants.inventory_quantity`; null when omitted. */
  inventoryQuantity: number | null;
  /** Sellable on the storefront (in stock or not inventory-managed). */
  isActive: boolean;
}

/** Clickable region on a lifestyle image linking to another product PDP. */
export interface ProductImageHotspot {
  xPct: number;
  yPct: number;
  productSlug: string;
  label?: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  category: string | null;
  status: string;
  brand: string | null;
  /** ISO timestamp when present (for sort). */
  createdAt: string | null;
  images: ProductImage[];
  /** Combined image + video slides for the product page gallery. */
  gallerySlides: ProductGallerySlide[];
  variants: ProductVariant[];
  /** From the commerce API product metadata. */
  videoUrl: string | null;
  weightKg: number | null;
  dimensionsLabel: string | null;
  material: string | null;
  /** Optional lifestyle hero image URL with clickable hotspots. */
  lifestyleImageUrl: string | null;
  hotspots: ProductImageHotspot[];
  /** Related product handles for cross-sell (same category or explicit list). */
  relatedHandles: string[];
  /** SEO helper stored in metadata; storefront can prefer over auto-truncated description. */
  seoDescription: string | null;
  guitarSpecs: GuitarProductSpecs | null;
  audioDemos: ProductAudioDemo[];
  trustContent: ProductTrustContent | null;
  /** Optional merchandising attributes authored in the commerce source. */
  attributes: Array<{ name: string; value: string }>;
  /** POS tags and keywords used by search, filtering, and merchandising badges. */
  tags: string[];
  /** Commerce-source flag used to select the homepage hero product. */
  isBestSeller: boolean;
}

export {
  inferReviewProofMedia,
  type ReviewProofMedia,
  type ReviewProofMediaKind,
} from "./review-proof-media";
