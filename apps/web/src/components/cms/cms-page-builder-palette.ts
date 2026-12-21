import {
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
} from "lucide-react";
import {
  listCmsBlockPalette,
  type CmsComponentDefinition,
} from "@universal-music-store/platform-data";
import {
  UVS_DEFINITIONS,
  type VisualComponentDefinition,
} from "@/lib/visual-editor/component-definitions";

export type CanvasDevice =
  | "responsive"
  | "4k"
  | "laptop-l"
  | "laptop"
  | "surface-pro-7"
  | "ipad-air"
  | "ipad-mini"
  | "surface-duo"
  | "iphone-15-pro-max"
  | "pixel-8"
  | "iphone-15-pro"
  | "galaxy-s24-ultra"
  | "iphone-se";

export const CMS_CANVAS_DEVICES = [
  ["responsive", "Responsive", "100%", "calc(100dvh - 128px)", Monitor],
  ["4k", "4K", "3840px", "2160px", Monitor],
  ["laptop-l", "Laptop L", "1440px", "900px", Laptop],
  ["laptop", "Laptop", "1366px", "768px", Laptop],
  ["surface-pro-7", "Surface Pro 7", "912px", "1368px", Tablet],
  ["ipad-air", "iPad Air", "820px", "1180px", Tablet],
  ["ipad-mini", "iPad Mini", "768px", "1024px", Tablet],
  ["surface-duo", "Surface Duo", "540px", "720px", Tablet],
  ["iphone-15-pro-max", "iPhone 15 Pro Max", "430px", "932px", Smartphone],
  ["pixel-8", "Pixel 8", "412px", "915px", Smartphone],
  ["iphone-15-pro", "iPhone 15 Pro", "393px", "852px", Smartphone],
  ["galaxy-s24-ultra", "Samsung Galaxy S24 Ultra", "412px", "915px", Smartphone],
  ["iphone-se", "iPhone SE", "375px", "667px", Smartphone],
] as const satisfies ReadonlyArray<
  readonly [CanvasDevice, string, string, string, typeof Monitor]
>;

export function componentPaletteGroup(category: string) {
  switch (category.toLowerCase()) {
    case "global":
      return "Server Components";
    case "sections":
      return "Bootstrap 5";
    case "commerce":
      return "Ecommerce";
    case "content":
      return "Content";
    default:
      return "Base";
  }
}

export function sourcePaletteGroup(type: string) {
  if (type === "_base" || type.startsWith("html/")) return "Base";
  if (type.startsWith("config/")) return "Bootstrap 5";
  if (type.startsWith("elements/")) return "Elements";
  if (type.startsWith("embeds/")) return "Embeds";
  if (type.startsWith("ecommerce/")) return "Ecommerce";
  if (type.startsWith("components/")) return "Server Components";
  if (type.startsWith("widgets/")) return "Widgets";
  return "Base";
}

const VISUAL_EDITOR_PALETTE_GROUP_ORDER = [
  "Base",
  "Bootstrap 5",
  "Elements",
  "Embeds",
  "Widgets",
  "Server Components",
  "Content",
  "Ecommerce",
];

export function comparePaletteGroups(
  [left]: [string, unknown],
  [right]: [string, unknown],
) {
  const leftRank = VISUAL_EDITOR_PALETTE_GROUP_ORDER.indexOf(left);
  const rightRank = VISUAL_EDITOR_PALETTE_GROUP_ORDER.indexOf(right);
  return (
    (leftRank === -1 ? VISUAL_EDITOR_PALETTE_GROUP_ORDER.length : leftRank) -
      (rightRank === -1 ? VISUAL_EDITOR_PALETTE_GROUP_ORDER.length : rightRank) ||
    left.localeCompare(right)
  );
}

export const BLOCK_TYPES = listCmsBlockPalette().map((item) => ({
  ...item,
  group: componentPaletteGroup(item.group),
}));

export function groupCmsDefinitions(
  definitions: CmsComponentDefinition[],
) {
  return definitions.reduce<Record<string, CmsComponentDefinition[]>>(
    (acc, definition) => {
      const group = componentPaletteGroup(definition.category);
      (acc[group] ??= []).push(definition);
      return acc;
    },
    {},
  );
}

export function groupVisualDefinitions() {
  return UVS_DEFINITIONS.reduce<Record<string, VisualComponentDefinition[]>>(
    (acc, definition) => {
      const group = sourcePaletteGroup(definition.type);
      const items = (acc[group] ??= []);
      if (!items.some((item) => item.type === definition.type)) {
        items.push(definition);
      }
      return acc;
    },
    {},
  );
}

export function paletteGroups(
  groupedDefinitions: Record<string, unknown>,
  groupedSourceDefinitions: Record<string, unknown>,
) {
  return Array.from(
    new Set([
      ...Object.keys(groupedDefinitions),
      ...Object.keys(groupedSourceDefinitions),
    ]),
  )
    .map((group) => [group, null] as [string, null])
    .sort(comparePaletteGroups)
    .map(([group]) => group);
}
