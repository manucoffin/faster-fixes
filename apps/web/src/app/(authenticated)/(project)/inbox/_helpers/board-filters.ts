import {
  FEEDBACK_PRIORITIES,
  type FeedbackPriority,
  isFeedbackOverdue,
} from "@/app/_domains/feedback";
import { getFeedbackPriorityLabel } from "@/app/_domains/feedback/_helpers/feedback-priority";

// The Task board's triage filters. They live in the address beside `source`
// and `sort`: `assignee` (`me`, `none` or a Member id), `due` (`overdue` or
// `next-7-days`), `priority` (levels and `none`, comma-separated, any of) and
// `label` (Label ids, comma-separated, all required). Awaiting reply keeps its
// own `awaitingReply` parameter. `today` is the calendar day of the person
// looking, as `YYYY-MM-DD`, so a test can pin it.

export const BOARD_DUE_FILTERS = ["overdue", "next-7-days"] as const;
export type BoardDueFilter = (typeof BOARD_DUE_FILTERS)[number];

export const BOARD_PRIORITY_FILTERS = [...FEEDBACK_PRIORITIES, "none"] as const;
export type BoardPriorityFilter = (typeof BOARD_PRIORITY_FILTERS)[number];

export type BoardFilters = {
  isAwaitingReplyOnly: boolean;
  /** `me` is stored as such, so a shared address means the reader's own work. */
  assignee: string | null;
  due: BoardDueFilter | null;
  priorities: BoardPriorityFilter[];
  labelIds: string[];
};

export const NO_BOARD_FILTERS: BoardFilters = {
  isAwaitingReplyOnly: false,
  assignee: null,
  due: null,
  priorities: [],
  labelIds: [],
};

export type BoardFilterParams = {
  awaitingReply: string | null;
  assignee: string | null;
  due: string | null;
  priority: string | null;
  label: string | null;
};

const DUE_FILTER_NAMES: Record<BoardDueFilter, string> = {
  overdue: "Overdue",
  "next-7-days": "Due in the next 7 days",
};

/** The dashboard's words for a due date filter. */
export function getBoardDueFilterLabel(due: BoardDueFilter) {
  return DUE_FILTER_NAMES[due];
}

/** The dashboard's words for a Priority filter, "No priority" included. */
export function getBoardPriorityFilterLabel(priority: BoardPriorityFilter) {
  return priority === "none"
    ? "No priority"
    : getFeedbackPriorityLabel(priority);
}

function splitList(value: string | null) {
  if (!value) return [];
  return [
    ...new Set(
      value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ];
}

function isOneOf<T extends string>(
  values: readonly T[],
  value: string,
): value is T {
  return (values as readonly string[]).includes(value);
}

/** The filters an address holds; a malformed value is left out. */
export function parseBoardFilters(params: BoardFilterParams): BoardFilters {
  // An empty `assignee=` is no filter.
  const assignee = params.assignee?.trim().length
    ? params.assignee.trim()
    : null;
  const due = params.due?.trim() ?? "";
  return {
    isAwaitingReplyOnly: params.awaitingReply === "true",
    assignee,
    due: isOneOf(BOARD_DUE_FILTERS, due) ? due : null,
    // Kept in the order of the levels, so the chips read the same way.
    priorities: BOARD_PRIORITY_FILTERS.filter((p) =>
      splitList(params.priority).includes(p),
    ),
    labelIds: splitList(params.label),
  };
}

/** The address of some filters; an inactive filter stays out of it. */
export function serializeBoardFilters(
  filters: BoardFilters,
): BoardFilterParams {
  return {
    awaitingReply: filters.isAwaitingReplyOnly ? "true" : null,
    assignee: filters.assignee,
    due: filters.due,
    priority: filters.priorities.length ? filters.priorities.join(",") : null,
    label: filters.labelIds.length ? filters.labelIds.join(",") : null,
  };
}

export type BoardFilterOptions = {
  currentMemberId: string | null;
  /** `null` while the list is not loaded: every id is then kept. */
  memberIds: string[] | null;
  /** `null` while the list is not loaded: every id is then kept. */
  labelIds: string[] | null;
};

/**
 * The filters that apply: a value that no longer exists, such as a deleted
 * Label or a Member who left, is ignored rather than emptying the board with
 * no explanation.
 */
export function resolveBoardFilters(
  filters: BoardFilters,
  { currentMemberId, memberIds, labelIds }: BoardFilterOptions,
): BoardFilters {
  const isKnownAssignee =
    filters.assignee === "none" ||
    (filters.assignee === "me"
      ? currentMemberId !== null
      : filters.assignee !== null &&
        (memberIds === null || memberIds.includes(filters.assignee)));

  return {
    ...filters,
    assignee: isKnownAssignee ? filters.assignee : null,
    labelIds:
      labelIds === null
        ? filters.labelIds
        : filters.labelIds.filter((id) => labelIds.includes(id)),
  };
}

function addDays(day: string, days: number) {
  const instant = new Date(`${day}T00:00:00.000Z`);
  instant.setUTCDate(instant.getUTCDate() + days);
  return instant.toISOString().slice(0, 10);
}

type BoardFilterItem = {
  status: string;
  awaitingReplySince: Date | null;
  assignee: { id: string } | null;
  priority: FeedbackPriority | null;
  dueDate: string | null;
  labels: { id: string }[];
};

type BoardFilterContext = {
  today: string;
  currentMemberId: string | null;
};

function matchesDueFilter(
  item: BoardFilterItem,
  due: BoardDueFilter,
  today: string,
) {
  if (due === "overdue") return isFeedbackOverdue(item, today);
  // From today to the seventh day after it, both included; finished work is
  // left out, as for Overdue.
  return (
    item.dueDate !== null &&
    item.dueDate >= today &&
    item.dueDate <= addDays(today, 7) &&
    item.status !== "resolved" &&
    item.status !== "archived"
  );
}

/** Whether a Feedback passes every filter; pass resolved filters. */
export function matchesBoardFilters(
  item: BoardFilterItem,
  filters: BoardFilters,
  { today, currentMemberId }: BoardFilterContext,
) {
  if (filters.isAwaitingReplyOnly && item.awaitingReplySince === null) {
    return false;
  }

  if (filters.assignee !== null) {
    const assigneeId = item.assignee?.id ?? null;
    if (filters.assignee === "none") {
      if (assigneeId !== null) return false;
    } else {
      const wanted =
        filters.assignee === "me" ? currentMemberId : filters.assignee;
      if (assigneeId === null || assigneeId !== wanted) return false;
    }
  }

  if (filters.due !== null && !matchesDueFilter(item, filters.due, today)) {
    return false;
  }

  if (
    filters.priorities.length > 0 &&
    !filters.priorities.includes(item.priority ?? "none")
  ) {
    return false;
  }

  const itemLabelIds = item.labels.map((label) => label.id);
  return filters.labelIds.every((id) => itemLabelIds.includes(id));
}

/**
 * How many Feedback the Awaiting reply filter keeps under the other filters.
 * The count ignores whether that filter is on, so it holds still while its
 * switch toggles; Archived Feedback are left to the Archive tab.
 */
export function countAwaitingReply(
  items: BoardFilterItem[],
  filters: BoardFilters,
  context: BoardFilterContext,
) {
  return items.filter(
    (item) =>
      item.status !== "archived" &&
      matchesBoardFilters(
        item,
        { ...filters, isAwaitingReplyOnly: true },
        context,
      ),
  ).length;
}

export type BoardFilterChip = {
  key: string;
  field: string;
  value: string | null;
  labelColor?: string;
  /** The filters once this chip is removed. */
  without: BoardFilters;
};

type BoardFilterChipNames = {
  members: { id: string; name: string | null }[];
  /** `undefined` while the list is not loaded: a Label then reads "Unknown". */
  labels: { id: string; name: string; color: string }[] | undefined;
};

function nameAssigneeFilter(
  assignee: string,
  members: BoardFilterChipNames["members"],
) {
  if (assignee === "me") return "Me";
  if (assignee === "none") return "Unassigned";
  return members.find((m) => m.id === assignee)?.name ?? "Unknown";
}

/**
 * One removable chip per active value, in the order of the popover. Pass
 * resolved filters, so a value that no longer exists has no chip.
 */
export function listBoardFilterChips(
  filters: BoardFilters,
  { members, labels }: BoardFilterChipNames,
): BoardFilterChip[] {
  const chips: BoardFilterChip[] = [];

  if (filters.isAwaitingReplyOnly) {
    chips.push({
      key: "awaiting-reply",
      field: "Awaiting reply",
      value: null,
      without: { ...filters, isAwaitingReplyOnly: false },
    });
  }

  if (filters.assignee !== null) {
    chips.push({
      key: "assignee",
      field: "Assignee",
      value: nameAssigneeFilter(filters.assignee, members),
      without: { ...filters, assignee: null },
    });
  }

  if (filters.due !== null) {
    chips.push({
      key: "due",
      field: "Due date",
      value: getBoardDueFilterLabel(filters.due),
      without: { ...filters, due: null },
    });
  }

  for (const priority of filters.priorities) {
    chips.push({
      key: `priority:${priority}`,
      field: "Priority",
      value: getBoardPriorityFilterLabel(priority),
      without: {
        ...filters,
        priorities: filters.priorities.filter((p) => p !== priority),
      },
    });
  }

  for (const labelId of filters.labelIds) {
    const label = labels?.find((l) => l.id === labelId);
    chips.push({
      key: `label:${labelId}`,
      field: "Label",
      value: label?.name ?? "Unknown",
      labelColor: label?.color,
      without: {
        ...filters,
        labelIds: filters.labelIds.filter((id) => id !== labelId),
      },
    });
  }

  return chips;
}

/** Adds a value to a list, or takes it out when it is there. */
export function toggleInList<T>(list: T[], value: T) {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}
