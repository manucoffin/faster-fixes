"use client";

import { useFeedbackMutations } from "@/app/(authenticated)/(project)/inbox/_features/feedback-mutations/use-feedback-mutations";
import {
  closestCorners,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import * as React from "react";
import {
  type BoardSort,
  resolveDropNeighbours,
  sortColumnFeedback,
} from "../../_helpers/board-column-order";
import {
  type BoardSource,
  matchesBoardSource,
} from "../../_helpers/board-source";
import { useMediaQuery } from "@/app/_hooks/use-media-query";
import { toLocalCalendarDay } from "@/app/_domains/feedback/_helpers/feedback-due-date";
import { matchesBoardFilters } from "../../_helpers/board-filters";
import { AppliedBoardFilters } from "../filters/applied-board-filters.client";
import type { BoardFiltersState } from "../filters/use-board-filters";
import { BulkActionToolbar } from "../actions-toolbar/bulk-action-toolbar.client";
import type { ListFeedbackOutput } from "../../_services/list-feedback";
import { readDropStatus } from "../../_helpers/board-drop-target";
import { BoardSummaryStrip } from "./board-summary-strip";
import { KanbanCardOverlay } from "./kanban-card.client";
import { KanbanColumnBody } from "./kanban-column.client";
import { KanbanMobile } from "./kanban-mobile.client";

type FeedbackItem = ListFeedbackOutput[number];

type KanbanBoardProps = {
  projectId: string;
  feedback: FeedbackItem[];
  source: BoardSource;
  sort: BoardSort;
  boardFilters: BoardFiltersState;
  onSelectFeedback: (id: string) => void;
};

// Tailwind's `lg` breakpoint, where the columns fit side by side.
const DESKTOP_QUERY = "(min-width: 64rem)";

const COLUMNS = [
  { id: "new", title: "New" },
  { id: "in_progress", title: "In Progress" },
  { id: "resolved", title: "Resolved" },
] as const;

// A drop on the column itself rather than on a card lands at the bottom. Within
// a column the sortable already reports the slot. The target column of a
// cross-column drop opens no gap, so the card goes above or below the hovered
// card depending on which half it was dropped on.
function resolveDropIndex(
  { active, over }: DragEndEvent,
  overIndex: number,
  columnLength: number,
  isSameColumn: boolean,
) {
  if (overIndex === -1 || !over) return columnLength;
  if (isSameColumn) return overIndex;
  const dragged = active.rect.current.translated;
  if (!dragged) return overIndex;
  const isBelow =
    dragged.top + dragged.height / 2 > over.rect.top + over.rect.height / 2;
  return isBelow ? overIndex + 1 : overIndex;
}

export function KanbanBoard({
  projectId,
  feedback,
  source,
  sort,
  boardFilters,
  onSelectFeedback,
}: KanbanBoardProps) {
  const { filters, currentMemberId } = boardFilters;
  const { updateStatus, bulkUpdateStatus, moveFeedback } =
    useFeedbackMutations();
  // Only the layout on screen is mounted: hiding the other one with CSS would
  // still render its cards.
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [activeId, setActiveId] = React.useState<string | null>(null);

  const sensors = useSensors(
    // The whole card is the drag source, so a click must still open it: the
    // mouse drags only after moving, touch only after a long press (so the
    // board still scrolls).
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // The board under the source filter alone: the "N of M shown" total.
  const onBoard = React.useMemo(
    () =>
      feedback.filter(
        (f) => f.status !== "archived" && matchesBoardSource(f, source),
      ),
    [feedback, source],
  );
  const today = toLocalCalendarDay(new Date());
  const filtered = React.useMemo(
    () =>
      onBoard.filter((f) =>
        matchesBoardFilters(f, filters, { today, currentMemberId }),
      ),
    [onBoard, filters, today, currentMemberId],
  );

  const grouped = React.useMemo(() => {
    const map: Record<string, FeedbackItem[]> = {
      new: [],
      in_progress: [],
      resolved: [],
    };
    for (const item of filtered) {
      map[item.status]?.push(item);
    }
    for (const [key, items] of Object.entries(map)) {
      map[key] = sortColumnFeedback(items, sort);
    }
    return map;
  }, [filtered, sort]);

  function handleDragStart(event: DragStartEvent) {
    setActiveId(event.active.id as string);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const { active, over } = event;
    const feedbackId = active.id as string;
    const newStatus = readDropStatus(over);

    const item = feedback.find((f) => f.id === feedbackId);
    if (!item || !over || !newStatus) return;

    const isSameColumn = item.status === newStatus;

    // A date sort orders the column itself, so a drop there only ever changes
    // the Status and a same-column drop does nothing.
    if (sort !== "manual") {
      if (!isSameColumn) updateStatus(feedbackId, newStatus);
      return;
    }
    if (over.id === feedbackId) return;

    // Under the filters these are the visible cards, so the card lands
    // between its visible neighbours.
    const columnIds = (grouped[newStatus] ?? []).map((f) => f.id);
    const overIndex = columnIds.indexOf(over.id as string);
    const target = resolveDropNeighbours(
      columnIds,
      feedbackId,
      resolveDropIndex(event, overIndex, columnIds.length, isSameColumn),
    );

    if (isSameColumn) {
      const current = resolveDropNeighbours(
        columnIds,
        feedbackId,
        columnIds.indexOf(feedbackId),
      );
      if (
        target.beforeId === current.beforeId &&
        target.afterId === current.afterId
      ) {
        return;
      }
    }

    moveFeedback(feedbackId, newStatus, target.beforeId, target.afterId);
  }

  function handleDragCancel() {
    setActiveId(null);
  }

  const activeFeedback = activeId
    ? (feedback.find((f) => f.id === activeId) ?? null)
    : null;

  function handleToggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleToggleSelectAll(_columnId: string, itemIds: string[]) {
    setSelectedIds((prev) => {
      const allSelected = itemIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        for (const id of itemIds) next.delete(id);
      } else {
        for (const id of itemIds) next.add(id);
      }
      return next;
    });
  }

  function handleBulkAction(status: string) {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    bulkUpdateStatus(ids, status);
    setSelectedIds(new Set());
  }

  const bulkToolbar = (
    <BulkActionToolbar
      projectId={projectId}
      selectedIds={feedback.flatMap((f) =>
        selectedIds.has(f.id) ? [f.id] : [],
      )}
      onMoveToStatus={(status) => handleBulkAction(status)}
      onArchive={() => handleBulkAction("archived")}
      onClearSelection={() => setSelectedIds(new Set())}
    />
  );

  const appliedFilters = (
    <AppliedBoardFilters
      state={boardFilters}
      shownCount={filtered.length}
      totalCount={onBoard.length}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      {isDesktop ? (
        <>
          {/* top-13 is the height of the sticky filter row in InboxTabs. */}
          <div className="sticky top-13 z-10 -mb-2 flex flex-col gap-2 bg-background pb-2">
            {appliedFilters}
            <BoardSummaryStrip
              columns={COLUMNS}
              feedback={filtered}
              selectedIds={selectedIds}
              onToggleSelectAll={handleToggleSelectAll}
            />
            {bulkToolbar}
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <div className="grid grid-cols-3 gap-4">
              {COLUMNS.map((col) => (
                <KanbanColumnBody
                  key={col.id}
                  id={col.id}
                  items={grouped[col.id] ?? []}
                  selectedIds={selectedIds}
                  isSortable={sort === "manual"}
                  onToggleSelect={handleToggleSelect}
                  onSelectFeedback={onSelectFeedback}
                />
              ))}
            </div>
            {/* dropAnimation=null avoids the overlay sliding back to the source
                slot when the item has actually moved to another column. */}
            <DragOverlay dropAnimation={null}>
              {activeFeedback ? (
                <KanbanCardOverlay
                  feedback={activeFeedback}
                  isSelected={selectedIds.has(activeFeedback.id)}
                />
              ) : null}
            </DragOverlay>
          </DndContext>
        </>
      ) : (
        <>
          {appliedFilters}
          <KanbanMobile
            columns={COLUMNS}
            grouped={grouped}
            selectedIds={selectedIds}
            toolbar={bulkToolbar}
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onSelectFeedback={onSelectFeedback}
          />
        </>
      )}
    </div>
  );
}
