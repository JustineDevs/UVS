export type CommerceInvalidationClassification =
  | "editorial_only"
  | "merchandising_only"
  | "sellability_affecting"
  | "checkout_affecting";

export type CommerceInvalidationRevalidationPlan = {
  tags: string[];
  paths: string[];
};

export function buildCmsInvalidationRevalidationPlan(): CommerceInvalidationRevalidationPlan {
  return {
    tags: [
      "cms:pages",
      "cms:navigation",
      "cms:metadata",
      "cms:sitemap",
      "cms:redirects",
      "cms:experiments",
      "cms:media",
    ],
    paths: ["/", "/blog", "/contact", "/faq", "/help", "/sitemap.xml"],
  };
}

/** Keep local CMS saves aligned with the external publish webhook. */
export function buildCmsEntryInvalidationRevalidationPlan(input: {
  slug: string;
  kind?: "page" | "blog";
}): CommerceInvalidationRevalidationPlan {
  const slug = input.slug.trim().replace(/^\/+|\/+$/g, "");
  const entryPath =
    !slug || slug === "home"
      ? "/"
      : input.kind === "blog"
        ? `/blog/${slug}`
        : `/p/${slug}`;
  const base = buildCmsInvalidationRevalidationPlan();
  return {
    tags: [...new Set([...base.tags, `cms:${input.kind ?? "page"}:${slug || "home"}`])].sort(),
    paths: [...new Set([...base.paths, entryPath])].sort(),
  };
}

/**
 * Pure plan for Next.js cache revalidation (tags + paths). Used by
 * `POST /api/internal/invalidate-commerce-state` and unit tests (no `next/cache` import).
 */
export function buildCommerceInvalidationRevalidationPlan(input: {
  productHandles: string[];
  collectionHandlesLowercase: string[];
  classification: CommerceInvalidationClassification;
}): CommerceInvalidationRevalidationPlan {
  const tagSet = new Set<string>();
  const pathSet = new Set<string>();

  for (const handle of input.productHandles) {
    tagSet.add(`product:${handle}`);
    pathSet.add(`/shop/${handle}`);
  }

  for (const cat of input.collectionHandlesLowercase) {
    tagSet.add(`collection:${cat}`);
    pathSet.add(`/collections/${cat}`);
  }

  for (const tag of [
    "catalog:list",
    "catalog:search",
    "storefront:catalog-categories",
    "storefront:catalog-facets",
    "storefront:home",
    "collections:index",
  ]) {
    tagSet.add(tag);
  }
  if (input.classification !== "editorial_only") {
    tagSet.add("storefront:home");
    tagSet.add("collections:index");
  }
  for (const path of ["/", "/shop", "/collections", "/search"]) {
    pathSet.add(path);
  }

  return {
    tags: [...tagSet].sort(),
    paths: [...pathSet].sort(),
  };
}
