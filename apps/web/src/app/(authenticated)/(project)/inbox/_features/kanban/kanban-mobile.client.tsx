"use client";

import { DndContext } from "@dnd-kit/core";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import type { ListFeedbackOutput } from "../../_services/list-feedback";
import { KanbanCard } from "./kanban-card.client";
import { getFeedbackStatusAppearance } from "@/app/_domains/feedback/_components/feedback-status-appearance";
import { ColumnSelectCheckbox } from "./column-select-checkbox.client";
import { useRevealedCards } from "./use-revealed-cards";

type FeedbackItem = ListFeedbackOutput[number];

type KanbanColumn = { id: string; title: string };

type KanbanMobileProps = {
  columns: readonly [KanbanColumn, ...KanbanColumn[]];
  grouped: Record<string, FeedbackItem[]>;
  selectedIds: Set<string>;
  toolbar: React.ReactNode;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (columnId: string, itemIds: string[]) => void;
  onSelectFeedback: (id: string) => void;
};

export function KanbanMobile({
  columns,
  grouped,
  selectedIds,
  toolbar,
  onToggleSelect,
  onToggleSelectAll,
  onSelectFeedback,
}: KanbanMobileProps) {
  const [activeColumnId, setActiveColumnId] = React.useState(columns[0].id);
  const activeColumn =
    columns.find((col) => col.id === activeColumnId) ?? columns[0];
  const activeItemIds = (grouped[activeColumn.id] ?? []).map((i) => i.id);
  const selectedCount = activeItemIds.filter((id) =>
    selectedIds.has(id),
  ).length;

  return (
    <Tabs value={activeColumnId} onValueChange={setActiveColumnId}>
      <div className="sticky top-0 z-10 -mt-2 flex flex-col gap-2 bg-background py-2">
        <TabsList className="w-full">
          {columns.map((col) => (
            <TabsTrigger key={col.id} value={col.id}>
              <span
                className={cn(
                  "mr-1.5 size-2 rounded-full",
                  getFeedbackStatusAppearance(col.id).swatchClassName,
                )}
              />
              {col.title}
              <span className="ml-1.5 tabular-nums">
                ({(grouped[col.id] ?? []).length})
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        {activeItemIds.length > 0 && (
          // pl-3 lines this checkbox up with the ones inside the cards.
          <label className="flex h-7 items-center gap-2 pl-3 text-xs text-muted-foreground">
            <ColumnSelectCheckbox
              columnTitle={activeColumn.title}
              itemIds={activeItemIds}
              selectedIds={selectedIds}
              onToggle={() => onToggleSelectAll(activeColumn.id, activeItemIds)}
            />
            <span className="tabular-nums">
              {selectedCount === 0
                ? `Select all ${activeItemIds.length}`
                : `${selectedCount} of ${activeItemIds.length} selected`}
            </span>
          </label>
        )}

        {toolbar}
      </div>

      {columns.map((col) => (
        <TabsContent key={col.id} value={col.id}>
          <DndContext>
            <MobileCardList
              items={grouped[col.id] ?? []}
              selectedIds={selectedIds}
              onToggleSelect={onToggleSelect}
              onSelectFeedback={onSelectFeedback}
            />
          </DndContext>
        </TabsContent>
      ))}
    </Tabs>
  );
}

type MobileCardListProps = {
  items: FeedbackItem[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectFeedback: (id: string) => void;
};

function MobileCardList({
  items,
  selectedIds,
  onToggleSelect,
  onSelectFeedback,
}: MobileCardListProps) {
  const { revealed, hasMore, sentinelRef } = useRevealedCards(items);

  return (
    <div className="flex flex-col gap-2">
      {items.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground">
          No items
        </div>
      ) : (
        revealed.map((item) => (
          <KanbanCard
            key={item.id}
            feedback={item}
            isSelected={selectedIds.has(item.id)}
            // No drop target on mobile: status changes go through the panel or the bulk toolbar.
            isDraggable={false}
            isSortable={false}
            onToggleSelect={onToggleSelect}
            onSelect={onSelectFeedback}
          />
        ))
      )}
      {hasMore && (
        <div ref={sentinelRef} aria-hidden>
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </div>
  );
}
