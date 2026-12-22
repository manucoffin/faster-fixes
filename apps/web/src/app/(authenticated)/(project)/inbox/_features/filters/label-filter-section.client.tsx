"use client";

import { LabelDot } from "@/app/_domains/feedback/_components/label-dot";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { toggleInList } from "../../_helpers/board-filters";
import { LabelActionsDropdown } from "../labels/label-actions-dropdown.client";
import { NewLabelButton } from "../labels/new-label-button.client";
import { FilterSection, OptionRow } from "./filter-parts";
import type { BoardFiltersState } from "./use-board-filters";

type LabelFilterSectionProps = {
  state: BoardFiltersState;
};

/** The Label filter, which is also where the Organization's Labels are managed. */
export function LabelFilterSection({ state }: LabelFilterSectionProps) {
  const { filters, setFilters, labels, labelsQuery } = state;

  return (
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
              <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        Empty: (
          <Empty className="p-2">
            <EmptyHeader>
              <EmptyDescription>
                No labels yet. Create one to sort feedback across every project.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        Success: ({ data: organizationLabels }) => (
          // Runs to the panel's edge, so an overlay scrollbar never covers the
          // menus of the rows.
          <div className="-mr-3 flex max-h-56 flex-col gap-0.5 overflow-y-auto pr-3">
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
                action={<LabelActionsDropdown label={label} />}
              >
                <LabelDot color={label.color} className="size-2" />
                <span className="truncate">{label.name}</span>
              </OptionRow>
            ))}
          </div>
        ),
      })}
      {/* Outside the states above, so its dialog survives the first Label. */}
      {labels && <NewLabelButton labels={labels} />}
      {filters.labelIds.length > 1 && (
        <p className="px-1 pt-1 text-xs text-muted-foreground">
          Shows the feedback that carries every selected label.
        </p>
      )}
    </FilterSection>
  );
}
