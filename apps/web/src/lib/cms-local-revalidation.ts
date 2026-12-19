import { revalidatePath, revalidateTag } from "next/cache";
import { buildCmsEntryInvalidationRevalidationPlan, buildCmsInvalidationRevalidationPlan } from "@/lib/commerce-invalidation-plan";

type CmsEntryKind = "page" | "blog";

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const result = value.trim().replace(/^\/+|\/+$/g, "");
  return result || null;
}

/** Keep local CMS admin writes aligned with the external publish webhook. */
export function revalidateCmsStorefront(input: {
  slug?: unknown;
  kind?: CmsEntryKind;
  collectionHandle?: unknown;
} = {}): void {
  const slug = clean(input.slug);
  const collectionHandle = clean(input.collectionHandle)?.toLowerCase();
  const plan = slug
    ? buildCmsEntryInvalidationRevalidationPlan({ slug, kind: input.kind })
    : buildCmsInvalidationRevalidationPlan();
  const tags = new Set([...plan.tags, "storefront:cms"]);
  const paths = new Set(plan.paths);
  if (collectionHandle) {
    tags.add(`collection:cms:${collectionHandle}`);
    paths.add(`/collections/${collectionHandle}`);
    paths.add("/collections");
  }
  for (const tag of tags) revalidateTag(tag, "max");
  for (const path of paths) revalidatePath(path);
}
