import type {
  CmsBlock,
  CmsComponentDefinition,
  CmsComponentInstance,
} from "@universal-music-store/platform-data";
import {
  getCmsDefaultProps,
  getCmsComponentDefinition,
  listCmsBlockPalette,
  listCmsComponentDefinitions,
} from "@universal-music-store/platform-data";
import { resolvedComponentProps } from "./cms-component-props";
import { propertyLabel } from "./CmsBlockInspectorFields";
import type { ComponentNode } from "./CmsBuilderTree";

export const FIXED_CMS_COMPONENT_TYPES = new Set([
  "storefront_header",
  "header_navigation",
  "header_actions",
  "storefront_footer",
  "footer_columns",
  "cms_page_dom",
]);

export const CMS_BLOCK_LABELS: Record<string, string> = Object.fromEntries(
  listCmsBlockPalette().map((block) => [block.type, block.label]),
);
CMS_BLOCK_LABELS.unknown_component = "Unknown component";

export type CmsMutationShape =
  | {
      type: "insert" | "remove" | "move";
      nodeId?: string;
      parentId?: string | null;
      beforeParentId?: string | null;
      index?: number;
      slot?: string;
      node?: CmsBlock | CmsComponentInstance;
    }
  | {
      type: "set-prop" | "set-style";
      nodeId: string;
      key: string;
      before?: unknown;
      after?: unknown;
    }
  | {
      type: "set-attribute" | "set-text" | "set-html";
      nodeId: string;
      key?: string;
      before?: unknown;
      after?: unknown;
    };

export function makeCmsId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `block_${Date.now()}`;
}

export function createCmsComponentBlock(
  definition: CmsComponentDefinition,
  variantId = definition.defaultVariantId,
  id = makeCmsId(),
): CmsBlock {
  const type = definition.id.replaceAll("-", "_");
  const variant = definition.variants.find((item) => item.id === variantId);
  return {
    id,
    type,
    componentId: definition.id,
    variantId,
    props: {
      ...getCmsDefaultProps(type),
      ...definition.props.reduce<Record<string, unknown>>((acc, item) => {
        if (item.defaultValue !== undefined) acc[item.key] = item.defaultValue;
        return acc;
      }, {}),
      ...(variant?.props ?? {}),
    },
    slots: definition.slots.length ? {} : undefined,
  };
}

function flattenCmsNodes(blocks: CmsBlock[]) {
  const nodes: Array<{
    id: string;
    props: Record<string, unknown>;
    styles: Record<string, string>;
  }> = [];
  const visit = (instance: CmsComponentInstance) => {
    nodes.push({
      id: instance.id,
      props: instance.props,
      styles: instance.styleOverrides ?? {},
    });
    Object.values(instance.slots ?? {})
      .flat()
      .forEach(visit);
  };
  blocks.forEach((block) => {
    nodes.push({
      id: block.id,
      props: block.props,
      styles: block.styleOverrides ?? {},
    });
    Object.values(block.slots ?? {})
      .flat()
      .forEach(visit);
  });
  return nodes;
}

export function mutationForBlocks(
  before: CmsBlock[],
  after: CmsBlock[],
): CmsMutationShape {
  const beforeIds = before.map((block) => block.id);
  const afterIds = after.map((block) => block.id);
  const beforeIdSet = new Set(beforeIds);
  const afterIdSet = new Set(afterIds);
  if (
    after.length === before.length &&
    beforeIds.join("|") !== afterIds.join("|")
  ) {
    const moved = afterIds.find((id, index) => beforeIds[index] !== id);
    return {
      type: "move",
      nodeId: moved,
      parentId: null,
      beforeParentId: null,
      index: moved ? afterIds.indexOf(moved) : undefined,
      node: after.find((block) => block.id === moved),
    };
  }
  if (after.length === before.length + 1) {
    const node = after.find((block) => !beforeIdSet.has(block.id));
    return {
      type: "insert",
      nodeId: node?.id,
      parentId: null,
      index: node ? afterIds.indexOf(node.id) : undefined,
      node,
    };
  }
  if (after.length + 1 === before.length) {
    const node = before.find((block) => !afterIdSet.has(block.id));
    return {
      type: "remove",
      nodeId: node?.id,
      parentId: null,
      index: node ? beforeIds.indexOf(node.id) : undefined,
      node,
    };
  }
  const beforeNodes = flattenCmsNodes(before);
  const afterNodes = flattenCmsNodes(after);
  const changed = afterNodes.find((node) => {
    const old = beforeNodes.find((candidate) => candidate.id === node.id);
    return old && JSON.stringify(old.props) !== JSON.stringify(node.props);
  });
  if (changed) {
    const old = beforeNodes.find((node) => node.id === changed.id)!;
    return {
      type: "set-prop",
      nodeId: changed.id,
      key: "__props",
      before: old.props,
      after: changed.props,
    };
  }
  const styled = afterNodes.find((node) => {
    const old = beforeNodes.find((candidate) => candidate.id === node.id);
    return old && JSON.stringify(old.styles) !== JSON.stringify(node.styles);
  });
  if (styled) {
    const old = beforeNodes.find((node) => node.id === styled.id)!;
    return {
      type: "set-style",
      nodeId: styled.id,
      key: "__styles",
      before: old.styles,
      after: styled.styles,
    };
  }
  return {
    type: "set-prop",
    nodeId: after[0]?.id ?? before[0]?.id ?? "",
    key: "__noop",
    before: null,
    after: null,
  };
}

export function findCmsNode(
  blocks: CmsBlock[],
  nodeId: string,
): CmsBlock | CmsComponentInstance | undefined {
  for (const block of blocks) {
    if (block.id === nodeId) return block;
    const visit = (
      items: CmsComponentInstance[],
    ): CmsComponentInstance | undefined => {
      for (const item of items) {
        if (item.id === nodeId) return item;
        const nested = visit(Object.values(item.slots ?? {}).flat());
        if (nested) return nested;
      }
      return undefined;
    };
    const found = visit(Object.values(block.slots ?? {}).flat());
    if (found) return found;
  }
  return undefined;
}

function cmsMutationValue(
  blocks: CmsBlock[],
  mutation: CmsMutationShape,
  direction: "before" | "after",
) {
  if (mutation.type !== "set-prop" && mutation.type !== "set-style")
    return undefined;
  if (direction === "before" && mutation.before !== undefined)
    return mutation.before;
  if (direction === "after" && mutation.after !== undefined)
    return mutation.after;
  const node = findCmsNode(blocks, mutation.nodeId);
  if (!node) return undefined;
  if (mutation.type === "set-prop")
    return mutation.key === "__props" ? node.props : node.props[mutation.key];
  return mutation.key === "__styles"
    ? node.styleOverrides ?? {}
    : node.styleOverrides?.[mutation.key];
}

export function persistedCmsMutation(
  before: CmsBlock[],
  after: CmsBlock[],
  mutation?: CmsMutationShape,
): CmsMutationShape | undefined {
  const next = mutation ?? mutationForBlocks(before, after);
  if (!next) return undefined;
  if (next.type === "set-prop" || next.type === "set-style") {
    return {
      ...next,
      before: next.before ?? cmsMutationValue(before, next, "before"),
      after: next.after ?? cmsMutationValue(after, next, "after"),
    };
  }
  const structural = next as Extract<
    CmsMutationShape,
    { type: "insert" | "remove" | "move" }
  >;
  if (structural.node || !structural.nodeId) return structural;
  return { ...structural, node: findCmsNode(before, structural.nodeId) };
}

export function normalizeCmsBlocks(raw: unknown): CmsBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((value) => {
    const row =
      value && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};
    const requestedType = typeof row.type === "string" ? row.type : "";
    const type = requestedType || "unknown_component";
    const props =
      row.props && typeof row.props === "object"
        ? (row.props as Record<string, unknown>)
        : getCmsDefaultProps(type);
    return {
      ...row,
      id: typeof row.id === "string" && row.id ? row.id : makeCmsId(),
      type,
      componentId:
        typeof row.componentId === "string" ? row.componentId : undefined,
      variantId: typeof row.variantId === "string" ? row.variantId : undefined,
      slots:
        row.slots && typeof row.slots === "object" && !Array.isArray(row.slots)
          ? (row.slots as CmsBlock["slots"])
          : undefined,
      styleOverrides:
        row.styleOverrides &&
        typeof row.styleOverrides === "object" &&
        !Array.isArray(row.styleOverrides)
          ? (row.styleOverrides as Record<string, string>)
          : undefined,
      props:
        type === "unknown_component"
          ? {
              ...props,
              originalType: requestedType || "unknown",
              originalNode: row,
            }
          : props,
    } as CmsBlock;
  });
}

export function instanceOverrides(
  definition: CmsComponentDefinition | undefined,
  variantId: string | undefined,
  props: Record<string, unknown>,
) {
  const inherited = resolvedComponentProps(definition, variantId, {});
  return Object.fromEntries(
    Object.entries(props).filter(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(inherited[key]),
    ),
  );
}

export function findComponentInstance(
  instances: CmsComponentInstance[] | undefined,
  id: string,
): CmsComponentInstance | null {
  for (const instance of instances ?? []) {
    if (instance.id === id) return instance;
    const nested = Object.values(instance.slots ?? {}).flat();
    const match = findComponentInstance(nested, id);
    if (match) return match;
  }
  return null;
}

export function updateComponentInstances(
  instances: CmsComponentInstance[] | undefined,
  id: string,
  update: (_instance: CmsComponentInstance) => CmsComponentInstance,
): CmsComponentInstance[] | undefined {
  if (!instances) return instances;
  return instances.map((instance) => {
    if (instance.id === id) return update(instance);
    const slots = Object.fromEntries(
      Object.entries(instance.slots ?? {}).map(([slot, children]) => [
        slot,
        updateComponentInstances(children, id, update) ?? [],
      ]),
    );
    return { ...instance, slots };
  });
}

function removeInstanceFromSlots(
  slots: Record<string, CmsComponentInstance[]>,
  id: string,
): {
  slots: Record<string, CmsComponentInstance[]>;
  removed: CmsComponentInstance | null;
} {
  let removed: CmsComponentInstance | null = null;
  const next = Object.fromEntries(
    Object.entries(slots).map(([slot, items]) => {
      if (removed) return [slot, items];
      const directIndex = items.findIndex((item) => item.id === id);
      if (directIndex >= 0) {
        removed = items[directIndex];
        return [slot, items.filter((_, index) => index !== directIndex)];
      }
      const children = items.map((item) => {
        if (removed) return item;
        const result = removeInstanceFromSlots(item.slots ?? {}, id);
        if (result.removed) removed = result.removed;
        return result.removed ? { ...item, slots: result.slots } : item;
      });
      return [slot, children];
    }),
  ) as Record<string, CmsComponentInstance[]>;
  return { slots: next, removed };
}

function insertInstanceIntoSlots(
  slots: Record<string, CmsComponentInstance[]>,
  ownerId: string,
  slotName: string,
  child: CmsComponentInstance,
  index: number,
): { slots: Record<string, CmsComponentInstance[]>; inserted: boolean } {
  let inserted = false;
  const next = Object.fromEntries(
    Object.entries(slots).map(([slot, items]) => {
      const children = items.map((item) => {
        if (inserted) return item;
        if (item.id === ownerId) {
          const target = [...(item.slots?.[slotName] ?? [])];
          target.splice(Math.max(0, Math.min(index, target.length)), 0, child);
          inserted = true;
          return { ...item, slots: { ...item.slots, [slotName]: target } };
        }
        const result = insertInstanceIntoSlots(
          item.slots ?? {},
          ownerId,
          slotName,
          child,
          index,
        );
        if (result.inserted) inserted = true;
        return result.inserted ? { ...item, slots: result.slots } : item;
      });
      return [slot, children];
    }),
  ) as Record<string, CmsComponentInstance[]>;
  return { slots: next, inserted };
}

export function moveInstanceBetweenSlots(
  blocks: CmsBlock[],
  sourceBlockId: string,
  instanceId: string,
  targetOwnerId: string,
  targetSlot: string,
  targetIndex: number,
): CmsBlock[] {
  const sourceBlock = blocks.find((block) => block.id === sourceBlockId);
  if (!sourceBlock) return blocks;
  const removed = removeInstanceFromSlots(sourceBlock.slots ?? {}, instanceId);
  if (!removed.removed) return blocks;
  let inserted = false;
  const nextBlocks = blocks.map((block) => {
    if (block.id === sourceBlockId) {
      const sourceSlots = removed.slots;
      if (targetOwnerId === sourceBlockId) {
        const target = [...(sourceSlots[targetSlot] ?? [])];
        target.splice(
          Math.max(0, Math.min(targetIndex, target.length)),
          0,
          removed.removed!,
        );
        inserted = true;
        return { ...block, slots: { ...sourceSlots, [targetSlot]: target } };
      }
      const result = insertInstanceIntoSlots(
        sourceSlots,
        targetOwnerId,
        targetSlot,
        removed.removed!,
        targetIndex,
      );
      if (result.inserted) {
        inserted = true;
        return { ...block, slots: result.slots };
      }
      return block;
    }
    if (targetOwnerId !== block.id) {
      const target = insertInstanceIntoSlots(
        block.slots ?? {},
        targetOwnerId,
        targetSlot,
        removed.removed!,
        targetIndex,
      );
      if (target.inserted) {
        inserted = true;
        return { ...block, slots: target.slots };
      }
      return block;
    }
    const target = [...(block.slots?.[targetSlot] ?? [])];
    target.splice(
      Math.max(0, Math.min(targetIndex, target.length)),
      0,
      removed.removed!,
    );
    inserted = true;
    return { ...block, slots: { ...block.slots, [targetSlot]: target } };
  });
  return inserted ? nextBlocks : blocks;
}

function componentChildId(block: CmsBlock, key: string) {
  if (block.type === "storefront_header") {
    if (key === "navigation") return "header-navigation";
    if (key === "brand") return "header-brand";
    if (key === "actions") return "header-actions";
  }
  if (block.type === "header_navigation" && key === "brand")
    return "header-brand";
  if (block.type === "header_actions" && key === "self")
    return "header-actions";
  if (block.type === "storefront_footer") {
    if (key === "columns") return "footer-columns";
    if (key === "brand") return "footer-brand";
    if (key === "shopLinks") return "footer-shop-links";
    if (key === "supportLinks") return "footer-support-links";
    if (key === "socialLinks") return "footer-social-links";
  }
  if (block.id.startsWith("home-")) return `${block.id}-${key}`;
  return `${block.id}::${key}`;
}

function componentInstanceNodes(
  block: CmsBlock,
  instances: CmsComponentInstance[] | undefined,
  depth: number,
): ComponentNode[] {
  return (instances ?? []).flatMap((instance) => {
    const definition = listCmsComponentDefinitions().find(
      (item) => item.id === instance.componentId,
    );
    return [
      {
        id: instance.id,
        label: definition?.name ?? instance.componentId,
        blockId: block.id,
        depth,
        fixed: false,
        children: Object.entries(instance.slots ?? {}).flatMap(
          ([slot, children]) => [
            {
              id: `${instance.id}::slot::${slot}`,
              label: slot,
              blockId: block.id,
              depth: depth + 1,
              fixed: true,
              children: componentInstanceNodes(block, children, depth + 2),
            },
          ],
        ),
      },
    ];
  });
}

function componentChildren(block: CmsBlock): ComponentNode[] {
  const child = (
    key: string,
    label: string,
    propertyKey?: string,
    arrayIndex?: number,
  ): ComponentNode => ({
    id: componentChildId(block, key),
    label,
    blockId: block.id,
    depth: 1,
    propertyKey,
    arrayIndex,
  });
  const definition = getCmsComponentDefinition(block.componentId ?? block.type);
  return (definition?.props.map((item) => item.key) ?? []).map((key) =>
    child(key, propertyLabel(key), key),
  );
}

export function buildComponentTree(blocks: CmsBlock[]): ComponentNode[] {
  const byType = new Map(blocks.map((block) => [block.type, block]));
  const fixedChild = (
    block: CmsBlock,
    key: string,
    label: string,
    children: ComponentNode[] = [],
    depth = 1,
  ): ComponentNode => ({
    id: componentChildId(block, key),
    label,
    blockId: block.id,
    depth,
    fixed: true,
    children,
  });

  const header = byType.get("storefront_header");
  const navigation = byType.get("header_navigation");
  const actions = byType.get("header_actions");
  const footer = byType.get("storefront_footer");
  const footerColumns = byType.get("footer_columns");
  const headerTree = header
    ? {
        id: header.id,
        label: CMS_BLOCK_LABELS[header.type] ?? header.type,
        blockId: header.id,
        depth: 0,
        fixed: true,
        children: navigation
          ? [
              {
                ...fixedChild(
                  header,
                  "navigation",
                  CMS_BLOCK_LABELS[navigation.type] ?? navigation.type,
                ),
                children: [
                  fixedChild(navigation, "brand", "Brand", [], 2),
                  ...(actions
                    ? [
                        fixedChild(
                          actions,
                          "self",
                          CMS_BLOCK_LABELS[actions.type] ?? actions.type,
                          [],
                          2,
                        ),
                      ]
                    : []),
                ],
              },
            ]
          : [],
      }
    : null;
  const footerTree = footer
    ? {
        id: footer.id,
        label: CMS_BLOCK_LABELS[footer.type] ?? footer.type,
        blockId: footer.id,
        depth: 0,
        fixed: true,
        children: footerColumns
          ? [
              {
                ...fixedChild(
                  footer,
                  "columns",
                  CMS_BLOCK_LABELS[footerColumns.type] ?? footerColumns.type,
                ),
                children: [
                  fixedChild(footer, "brand", "Brand", [], 2),
                  fixedChild(footer, "shopLinks", "Shop links", [], 2),
                  fixedChild(footer, "supportLinks", "Support links", [], 2),
                  fixedChild(footer, "socialLinks", "Social links", [], 2),
                ],
              },
            ]
          : [],
      }
    : null;

  return blocks.flatMap((block) => {
    if (block.type === "storefront_header")
      return headerTree ? [headerTree] : [];
    if (block.type === "storefront_footer")
      return footerTree ? [footerTree] : [];
    if (
      block.type === "header_navigation" ||
      block.type === "header_actions" ||
      block.type === "footer_columns"
    )
      return [];
    return [
      {
        id: block.id,
        label: CMS_BLOCK_LABELS[block.type] ?? block.type,
        blockId: block.id,
        depth: 0,
        fixed: FIXED_CMS_COMPONENT_TYPES.has(block.type),
        children: [
          ...componentChildren(block),
          ...Object.entries(block.slots ?? {}).flatMap(([slot, instances]) => [
            {
              id: `${block.id}::slot::${slot}`,
              label: slot,
              blockId: block.id,
              depth: 1,
              fixed: true,
              children: componentInstanceNodes(block, instances, 2),
            },
          ]),
        ],
      },
    ];
  });
}

export function flattenComponentTree(nodes: ComponentNode[]): ComponentNode[] {
  return nodes.flatMap((node) => [
    node,
    ...flattenComponentTree(node.children ?? []),
  ]);
}
