"use client";

import type {
  CmsBlock,
  CmsComponentDefinition,
  CmsComponentInstance,
} from "@universal-music-store/platform-data";
import {
  DndContext,
  closestCenter,
  type DragEndEvent,
  type SensorDescriptor,
  type SensorOptions,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { DragEvent as ReactDragEvent } from "react";
import { SortableSlotItem } from "./CmsBuilderTree";

type Props = {
  selected: CmsBlock;
  selectedDefinition: CmsComponentDefinition;
  selectedEditorBlock: CmsBlock | null;
  selectedComponentId: string | null;
  componentDefinitions: CmsComponentDefinition[];
  disabled: boolean;
  sensors: SensorDescriptor<SensorOptions>[];
  onDropSlot: (_event: ReactDragEvent<HTMLDivElement>, _slotName: string) => void;
  onMoveInstance: (_slotName: string, _index: number, _delta: number) => void;
  onRemoveInstance: (_slotName: string, _index: number) => void;
  onSelectInstance: (_id: string) => void;
};

export function CmsInspectorSlotsPanel({
  selected,
  selectedDefinition,
  selectedEditorBlock,
  selectedComponentId,
  componentDefinitions,
  disabled,
  sensors,
  onDropSlot,
  onMoveInstance,
  onRemoveInstance,
  onSelectInstance,
}: Props) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold text-slate-700">Slots</p>
        <span className="text-[10px] text-slate-400">Drag to reorder</span>
      </div>
      <div className="mt-1 space-y-2">
        {selectedDefinition.slots.length ? (
          selectedDefinition.slots.map((slot) => (
            <div
              key={slot.name}
              data-testid={`cms-slot-${selected.id}-${slot.name}`}
              className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-2.5 transition-colors hover:border-slate-400 hover:bg-slate-50"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onDropSlot(event, slot.name)}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-700">
                  {slot.label}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-400 shadow-sm">
                  {selectedEditorBlock?.slots?.[slot.name]?.length ?? 0}
                </span>
              </div>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={({ active, over }: DragEndEvent) => {
                  if (!over || active.id === over.id) return;
                  const items = selectedEditorBlock?.slots?.[slot.name] ?? [];
                  const from = items.findIndex((item) => item.id === active.id);
                  const to = items.findIndex((item) => item.id === over.id);
                  if (from >= 0 && to >= 0) {
                    onMoveInstance(slot.name, from, to - from);
                  }
                }}
              >
                <SortableContext
                  items={(selectedEditorBlock?.slots?.[slot.name] ?? []).map(
                    (child) => child.id,
                  )}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="mt-2 space-y-1.5">
                    {(selectedEditorBlock?.slots?.[slot.name] ?? []).map(
                      (child: CmsComponentInstance, index, items) => {
                        const childDefinition = componentDefinitions.find(
                          (definition) => definition.id === child.componentId,
                        );
                        return (
                          <SortableSlotItem
                            key={child.id}
                            id={child.id}
                            label={childDefinition?.name ?? child.componentId}
                            disabled={disabled}
                            selected={selectedComponentId === child.id}
                            canMoveUp={index > 0}
                            canMoveDown={index < items.length - 1}
                            onSelect={() => onSelectInstance(child.id)}
                            onMove={(direction) =>
                              onMoveInstance(slot.name, index, direction)
                            }
                            onRemove={() =>
                              onRemoveInstance(slot.name, index)
                            }
                          />
                        );
                      },
                    )}
                  </div>
                </SortableContext>
              </DndContext>
            </div>
          ))
        ) : (
          <span className="text-[10px] text-slate-400">No slots defined</span>
        )}
      </div>
    </div>
  );
}
