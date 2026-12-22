"use client";

import { getLabelColorAppearance } from "@/app/_domains/feedback/_components/label-color-appearance";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { X } from "lucide-react";
import { listBoardFilterChips } from "../../_helpers/board-filters";
import type { BoardFiltersState } from "./use-board-filters";

type AppliedBoardFiltersProps = {
  state: BoardFiltersState;
  shownCount: number;
  totalCount: number;
};

/**
 * The active filters under the tabs, each removable, so a filtered board is
 * never mistaken for an empty one. Absent while no filter is set.
 */
export function AppliedBoardFilters({
  state,
  shownCount,
  totalCount,
}: AppliedBoardFiltersProps) {
  const { filters, setFilters, clearFilters, members, labels } = state;
  const chips = listBoardFilterChips(filters, {
    members,
    labels,
  });
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border bg-card pr-1 pl-2 text-xs"
        >
          <span className="shrink-0 text-muted-foreground">
            {chip.field}
            {chip.value && ":"}
          </span>
          {chip.labelColor && (
            <span
              aria-hidden
              className={cn(
                "size-2 shrink-0 rounded-full",
                getLabelColorAppearance(chip.labelColor).dotClassName,
              )}
            />
          )}
          {chip.value && (
            <span className="truncate font-medium">{chip.value}</span>
          )}
          <button
            type="button"
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={
              chip.value
                ? `Remove the filter ${chip.field}: ${chip.value}`
                : `Remove the filter ${chip.field}`
            }
            onClick={() => setFilters(chip.without)}
          >
            <X aria-hidden className="size-3" />
          </button>
        </span>
      ))}
      <Button
        variant="ghost"
        size="sm"
        className="h-7 text-xs"
        onClick={clearFilters}
      >
        Clear filters
      </Button>
      <span className="ml-auto text-xs text-muted-foreground tabular-nums">
        {shownCount} of {totalCount} shown
      </span>
    </div>
  );
}
