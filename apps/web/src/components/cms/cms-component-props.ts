import type { CmsComponentDefinition } from "@universal-music-store/platform-data";

export function resolvedComponentProps(
  definition: CmsComponentDefinition | undefined,
  variantId: string | undefined,
  props: Record<string, unknown>,
) {
  const defaults = Object.fromEntries(
    (definition?.props ?? [])
      .filter((item) => item.defaultValue !== undefined)
      .map((item) => [item.key, item.defaultValue]),
  );
  const variant = definition?.variants.find(
    (item) => item.id === (variantId ?? definition.defaultVariantId),
  );
  return { ...defaults, ...(variant?.props ?? {}), ...props };
}
