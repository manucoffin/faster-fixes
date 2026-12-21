"use client";

import { getLabelColorAppearance } from "@/app/_domains/feedback/_components/label-color-appearance";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
} from "@workspace/ui/components/empty";
import { Label } from "@workspace/ui/components/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { cn } from "@workspace/ui/lib/utils";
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
import type { BoardFiltersState } from "./use-board-filters";

type FilterSectionProps = {
  title: string;
  className?: string;
  children: React.ReactNode;
};

function FilterSection({ title, className, children }: FilterSectionProps) {
  return (
    <div
      role="group"
      aria-label={title}
      className={cn("flex flex-col gap-0.5 px-3 py-2.5", className)}
    >
      <p
        aria-hidden
        className="mb-1 px-1 text-xs font-medium text-muted-foreground"
      >
        {title}
      </p>
      {children}
    </div>
  );
}

type OptionRowProps = {
  isChecked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
};

function OptionRow({ isChecked, onToggle, children }: OptionRowProps) {
  return (
    <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-accent">
      <Checkbox checked={isChecked} onCheckedChange={onToggle} />
      {children}
    </label>
  );
}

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
  const { filters, setFilters, members, currentMemberId, labels, labelsQuery } =
    state;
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
        className="max-h-(--radix-popover-content-available-height) w-[calc(100vw-2rem)] overflow-y-auto p-0 lg:w-[460px]"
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

        <div className="grid grid-cols-1 lg:grid-cols-2 lg:divide-x">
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

          <div className="flex min-w-0 flex-col divide-y border-t lg:border-t-0">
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
            <FilterSection title="Labels">
              {matchQueryStatus(labelsQuery, {
                Loading: (
                  <div className="flex flex-col gap-1.5 px-1 py-1">
                    <Skeleton className="h-5 w-full" />
                    <Skeleton className="h-5 w-full" />
                  </div>
                ),
                Errored: (error) => (
                  <Empty className="p-2">
                    <EmptyHeader>
                      <EmptyDescription>
                        {getErrorMessage(error)}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ),
                Empty: (
                  <Empty className="p-2">
                    <EmptyHeader>
                      <EmptyDescription>
                        The Organization has no labels yet.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ),
                Success: ({ data: organizationLabels }) => (
                  <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto">
                    {organizationLabels.map((label) => (
                      <OptionRow
                        key={label.id}
                        isChecked={filters.labelIds.includes(label.id)}
                        onToggle={() =>
                          setFilters({
                            ...filters,
                            labelIds: toggleInList(filters.labelIds, label.id),
                          })
                        }
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            getLabelColorAppearance(label.color).dotClassName,
                          )}
                        />
                        <span className="truncate">{label.name}</span>
                      </OptionRow>
                    ))}
                  </div>
                ),
              })}
              {filters.labelIds.length > 1 && (
                <p className="px-1 pt-1 text-xs text-muted-foreground">
                  Shows the feedback that carries every selected label.
                </p>
              )}
            </FilterSection>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
