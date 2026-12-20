import type {
  CmsBlock,
  CmsComponentDefinition,
  CmsComponentInstance,
} from "@universal-music-store/platform-data";
import {
  getCmsDefaultProps,
} from "@universal-music-store/platform-data";
import { resolvedComponentProps } from "./cms-component-props";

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
