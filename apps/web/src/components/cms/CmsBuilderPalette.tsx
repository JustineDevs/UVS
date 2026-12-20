import Image from "next/image";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import type { CmsComponentDefinition } from "@universal-music-store/platform-data";
import type { VisualComponentDefinition } from "@/lib/visual-editor/component-definitions";
import { visualIconPath } from "./cms-page-builder-visual-utils";

type CmsPaletteBlock = {
  type: string;
  label: string;
  group: string;
};

export function CmsBuilderPalette({
  paletteTab,
  query,
  disabled,
  paletteGroups,
  groupedDefinitions,
  groupedSourceDefinitions,
  groupedBlocks,
  fixedComponentTypes,
  collapsedGroups,
  onToggleGroup,
  onAddBlock,
  onMessage,
}: {
  paletteTab: "components" | "sections";
  query: string;
  disabled: boolean;
  paletteGroups: string[];
  groupedDefinitions: Record<string, CmsComponentDefinition[]>;
  groupedSourceDefinitions: Record<string, VisualComponentDefinition[]>;
  groupedBlocks: Record<string, CmsPaletteBlock[]>;
  fixedComponentTypes: ReadonlySet<string>;
  collapsedGroups: Set<string>;
  onToggleGroup: (_group: string) => void;
  onAddBlock: (_type: string) => void;
  onMessage: (_message: string) => void;
}) {
  const normalizedQuery = query.trim().toLowerCase();
  const matches = (value: string) =>
    value.toLowerCase().includes(normalizedQuery);

  return (
    <>
      {paletteTab === "components" ? (
        <div className="space-y-5">
          {paletteGroups.map((group) => {
            const definitions = groupedDefinitions[group] ?? [];
            const sourceDefinitions = groupedSourceDefinitions[group] ?? [];
            return (
              <div key={group}>
                <PaletteGroupHeader
                  group={group}
                  collapsed={collapsedGroups.has(group)}
                  onToggle={() => onToggleGroup(group)}
                />
                {!collapsedGroups.has(group) ? (
                  <div className="space-y-1.5">
                    {definitions
                      .filter((definition) =>
                        matches(`${definition.name} ${definition.category}`),
                      )
                      .map((definition) => (
                        <div
                          key={definition.id}
                          className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2 py-1.5"
                        >
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            data-testid={`cms-component-drag-${definition.id}`}
                            draggable={!disabled}
                            onDragStart={(event) => {
                              event.dataTransfer.setData(
                                "application/x-cms-component",
                                definition.id,
                              );
                              event.dataTransfer.setData(
                                "application/x-cms-component-id",
                                definition.id,
                              );
                              event.dataTransfer.setData(
                                "application/x-uvs-component",
                                definition.id,
                              );
                            }}
                            onClick={() =>
                              onMessage(
                                `${definition.name} is ready to drag into the page.`,
                              )
                            }
                          >
                            <span className="block truncate text-[11px] font-medium text-slate-700">
                              {definition.name}
                            </span>
                            <span className="block truncate text-[10px] text-slate-400">
                              {definition.category} · {definition.variants.length} variants
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={disabled}
                            className="grid size-6 place-items-center rounded border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
                            onClick={() =>
                              onAddBlock(definition.id.replaceAll("-", "_"))
                            }
                            aria-label={`Add ${definition.name}`}
                          >
                            <Plus className="size-3" />
                          </button>
                        </div>
                      ))}
                    {sourceDefinitions.map((definition) => (
                      <div
                        key={definition.type}
                        className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2 py-1.5"
                      >
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left"
                          data-testid={`cms-visual-component-drag-${definition.type}`}
                          draggable={!disabled}
                          onDragStart={(event) => {
                            event.dataTransfer.setData(
                              "application/x-uvs-component",
                              `visual:${definition.type}`,
                            );
                          }}
                          onClick={() =>
                            onMessage(
                              `${definition.name ?? definition.type} is ready to add.`,
                            )
                          }
                        >
                          <Image
                            src={visualIconPath(definition)}
                            alt=""
                            aria-hidden="true"
                            width={28}
                            height={28}
                            className="mr-2 size-7 shrink-0 object-contain"
                          />
                          <span className="block truncate text-[11px] font-medium text-slate-700">
                            {definition.name ?? definition.type}
                          </span>
                          <span className="block truncate text-[10px] text-slate-400">
                            {definition.type}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {Object.entries(groupedBlocks).map(([group, items]) =>
        (paletteTab === "sections") !== (group === "Bootstrap 5") ? null : (
          <div key={group} className="mb-5">
            <PaletteGroupHeader
              group={group}
              collapsed={collapsedGroups.has(group)}
              onToggle={() => onToggleGroup(group)}
            />
            {!collapsedGroups.has(group) ? (
              <div className="grid grid-cols-2 gap-1.5">
                {items
                  .filter(
                    (item) =>
                      !fixedComponentTypes.has(item.type) &&
                      matches(`${item.label} ${group}`),
                  )
                  .map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      disabled={disabled}
                      onClick={() => onAddBlock(item.type)}
                      draggable={!disabled}
                      onDragStart={(event) => {
                        event.dataTransfer.setData(
                          "application/x-cms-block",
                          item.type,
                        );
                        event.dataTransfer.setData(
                          "application/x-uvs-component",
                          item.type,
                        );
                      }}
                      className="rounded border border-slate-200 bg-white px-2 py-2.5 text-left text-[11px] text-slate-600 hover:border-slate-400 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Plus className="mb-1 size-3 text-slate-400" />
                      {item.label}
                    </button>
                  ))}
              </div>
            ) : null}
          </div>
        ),
      )}
    </>
  );
}

function PaletteGroupHeader({
  group,
  collapsed,
  onToggle,
}: {
  group: string;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="mb-2 flex w-full items-center justify-between text-left text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500"
      aria-expanded={!collapsed}
      aria-label={`${collapsed ? "Expand" : "Collapse"} ${group}`}
    >
      <span>{group}</span>
      {collapsed ? (
        <ChevronRight className="size-3" />
      ) : (
        <ChevronDown className="size-3" />
      )}
    </button>
  );
}
