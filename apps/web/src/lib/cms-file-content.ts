import accessibility from "../../content/pages/accessibility.json";
import about from "../../content/pages/about.json";
import account from "../../content/pages/account.json";
import blog from "../../content/pages/blog.json";
import cart from "../../content/pages/cart.json";
import checkout from "../../content/pages/checkout.json";
import contact from "../../content/pages/contact.json";
import cookies from "../../content/pages/cookies.json";
import faq from "../../content/pages/faq.json";
import help from "../../content/pages/help.json";
import home from "../../content/pages/home.json";
import maintenance from "../../content/pages/maintenance.json";
import privacy from "../../content/pages/privacy.json";
import product from "../../content/pages/product.json";
import returns from "../../content/pages/returns.json";
import shop from "../../content/pages/shop.json";
import shipping from "../../content/pages/shipping.json";
import terms from "../../content/pages/terms.json";
import warranty from "../../content/pages/warranty.json";
import {
  getCmsComponentDefinition,
  validateCmsBlockInstance,
  type CmsBlock,
} from "@universal-music-store/platform-data";
import { z } from "zod";

const fileCmsSectionSchema = z.object({
  id: z.string().trim().min(1),
  type: z.string().trim().min(1),
  settings: z.record(z.string(), z.unknown()).default({}),
  variantId: z.string().trim().min(1).optional(),
  slots: z.record(z.string(), z.unknown()).optional(),
  styles: z.record(z.string(), z.string()).optional(),
});

const fileCmsPageSchema = z.object({
  schemaVersion: z.literal(1),
  slug: z.string(),
  title: z.string(),
  route: z.string().startsWith("/"),
  renderer: z.enum(["native-home", "native-route", "blocks"]),
  body: z.string().optional(),
  seo: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    canonicalUrl: z.string().optional(),
    imageUrl: z.string().optional(),
  }).optional(),
  sections: z.array(fileCmsSectionSchema),
});

type FileCmsSection = z.infer<typeof fileCmsSectionSchema>;

export type FileCmsPage = {
  schemaVersion: number;
  slug: string;
  title: string;
  route: string;
  renderer: "native-home" | "native-route" | "blocks";
  body?: string;
  seo?: {
    title?: string;
    description?: string;
    canonicalUrl?: string;
    imageUrl?: string;
  };
  sections: readonly FileCmsSection[];
};

const rawPages = [
  home,
  shop,
  cart,
  checkout,
  account,
  maintenance,
  product,
  about,
  help,
  contact,
  faq,
  shipping,
  returns,
  warranty,
  terms,
  privacy,
  cookies,
  accessibility,
  blog,
];

export function parseFileCmsPage(value: unknown): FileCmsPage {
  const page = fileCmsPageSchema.parse(value);
  for (const section of page.sections) {
    const definition = getCmsComponentDefinition(section.type);
    if (!definition) {
      throw new Error(`Unknown CMS component "${section.type}" in page "${page.slug || "/"}".`);
    }
    const errors = validateCmsBlockInstance({
      componentId: definition.id,
      variantId: section.variantId,
      props: section.settings,
      styles: section.styles,
    });
    if (errors.length) {
      throw new Error(`Invalid CMS section "${section.id}" in page "${page.slug || "/"}": ${errors.join("; ")}`);
    }
  }
  return page;
}

const pages: readonly FileCmsPage[] = rawPages.map(parseFileCmsPage);

const pagesBySlug = new Map(pages.map((page) => [page.slug, page]));

export const FILE_CMS_PAGES = pages;

export function getFileCmsPage(slug: string): FileCmsPage | null {
  const normalized = slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
  return pagesBySlug.get(normalized) ?? (normalized ? null : pagesBySlug.get("")) ?? null;
}

export function fileCmsPagePreviewPath(slug: string): string | null {
  const page = getFileCmsPage(slug);
  if (!page) return null;
  return page.slug === "product" ? "/shop" : page.route.replace(/\/\[.*?\]/g, "");
}

/**
 * Converts the validated file section contract into the existing CMS block contract.
 * Content validation happens when the catalog is loaded, so invalid AI edits fail
 * the build before they can reach the storefront or the editor.
 */
export function getFileCmsPageBlocks(slug: string): CmsBlock[] {
  const page = getFileCmsPage(slug);
  if (!page) return [];
  return page.sections.flatMap((section, index) => {
    const definition = getCmsComponentDefinition(section.type);
    if (!definition) return [];
    return [{
      id: section.id || `file-section-${index + 1}`,
      type: definition.id.replaceAll("-", "_"),
      componentId: definition.id,
      variantId: section.variantId,
      props: section.settings,
      slots: section.slots as CmsBlock["slots"] | undefined,
      styleOverrides: section.styles,
    } satisfies CmsBlock];
  });
}
