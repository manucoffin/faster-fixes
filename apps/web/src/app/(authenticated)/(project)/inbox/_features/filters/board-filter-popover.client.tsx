"use client";

import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { Switch } from "@workspace/ui/components/switch";
import { ListFilter, Minus, Reply } from "lucide-react";
import * as React from "react";
import { PriorityIcon } from "../../_components/priority-icon";
import {
  BOARD_DUE_FILTERS,
  BOARD_PRIORITY_FILTERS,
  type BoardPriorityFilter,
  getBoardDueFilterLabel,
  getBoardPriorityFilterLabel,
  listBoardFilterChips,
  toggleInList,
} from "../../_helpers/board-filters";
import { FilterSection, OptionRow } from "./filter-parts";
import { LabelFilterSection } from "./label-filter-section.client";
import type { BoardFiltersState } from "./use-board-filters";

type PriorityFilterIconProps = {
  priority: BoardPriorityFilter;
};

function PriorityFilterIcon({ priority }: PriorityFilterIconProps) {
  if (priority === "none") {
    return (
      <Minus aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    );
  }
  return <PriorityIcon priority={priority} />;
}

type BoardFilterPopoverProps = {
  state: BoardFiltersState;
  /** `null` while the board is not loaded. */
  awaitingReplyCount: number | null;
};

/** The Filter button beside the source filter and the sort, and its popover. */
export function BoardFilterPopover({
  state,
  awaitingReplyCount,
}: BoardFilterPopoverProps) {
  const { filters, setFilters, members, currentMemberId, labels } = state;
  const awaitingReplySwitchId = React.useId();
  const activeCount = listBoardFilterChips(filters, {
    members,
    labels,
  }).length;

  // Assignee and due date take one value at a time: picking the active one
  // again clears it.
  const toggleAssignee = (assignee: string) =>
    setFilters({
      ...filters,
      assignee: filters.assignee === assignee ? null : assignee,
    });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="gap-1.5">
          <ListFilter aria-hidden className="size-4" />
          Filter
          {activeCount > 0 && (
            <span
              aria-label={`${activeCount} active`}
              className="rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums"
            >
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        className="max-h-(--radix-popover-content-available-height) w-[calc(100vw-2rem)] overflow-y-auto p-0 md:w-[700px]"
      >
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <Label
            htmlFor={awaitingReplySwitchId}
            className="flex items-center gap-2 text-sm font-medium"
          >
            <Reply
              aria-hidden
              className="size-4 text-violet-700 dark:text-violet-300"
            />
            <span>
              Awaiting reply
              {awaitingReplyCount !== null && (
                <span className="font-normal text-muted-foreground tabular-nums">
                  {" "}
                  ({awaitingReplyCount})
                </span>
              )}
            </span>
          </Label>
          <Switch
            id={awaitingReplySwitchId}
            checked={filters.isAwaitingReplyOnly}
            onCheckedChange={(isAwaitingReplyOnly) =>
              setFilters({ ...filters, isAwaitingReplyOnly })
            }
          />
        </div>

        <div className="grid grid-cols-1 divide-y md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="flex min-w-0 flex-col divide-y">
            <FilterSection title="Assignee">
              {currentMemberId && (
                <OptionRow
                  isChecked={filters.assignee === "me"}
                  onToggle={() => toggleAssignee("me")}
                >
                  Assigned to me
                </OptionRow>
              )}
              <OptionRow
                isChecked={filters.assignee === "none"}
                onToggle={() => toggleAssignee("none")}
              >
                Unassigned
              </OptionRow>
              {/* The Member looking is "Assigned to me" above. */}
              {members
                .filter((member) => member.id !== currentMemberId)
                .map((member) => (
                  <OptionRow
                    key={member.id}
                    isChecked={filters.assignee === member.id}
                    onToggle={() => toggleAssignee(member.id)}
                  >
                    <span className="truncate">{member.name ?? "Unknown"}</span>
                  </OptionRow>
                ))}
            </FilterSection>
            <FilterSection title="Due date">
              {BOARD_DUE_FILTERS.map((due) => (
                <OptionRow
                  key={due}
                  isChecked={filters.due === due}
                  onToggle={() =>
                    setFilters({
                      ...filters,
                      due: filters.due === due ? null : due,
                    })
                  }
                >
                  {getBoardDueFilterLabel(due)}
                </OptionRow>
              ))}
            </FilterSection>
          </div>

          <FilterSection title="Priority">
            {BOARD_PRIORITY_FILTERS.map((priority) => (
              <OptionRow
                key={priority}
                isChecked={filters.priorities.includes(priority)}
                onToggle={() =>
                  setFilters({
                    ...filters,
                    priorities: BOARD_PRIORITY_FILTERS.filter((p) =>
                      toggleInList(filters.priorities, priority).includes(p),
                    ),
                  })
                }
              >
                <PriorityFilterIcon priority={priority} />
                {getBoardPriorityFilterLabel(priority)}
              </OptionRow>
            ))}
          </FilterSection>
          <LabelFilterSection state={state} />
        </div>
      </PopoverContent>
    </Popover>
  );
}
