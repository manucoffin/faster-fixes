import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import type { FeedbackStatus } from "../_types/feedback-status";
import { feedbackReadInclude, toFeedbackRead } from "./_feedback-read";

type FeedbackSortField =
  | "createdAt"
  | "updatedAt"
  | "awaitingReplySince"
  | "priority"
  | "dueDate";
type SortDirection = "asc" | "desc";

/** The sort fields a Feedback may hold no value for: those come last. */
const NULLABLE_SORT_FIELDS: readonly FeedbackSortField[] = [
  "awaitingReplySince",
  "priority",
  "dueDate",
];

/**
 * Where the previous page stopped: the last row's sort value and id. The
 * value is a number on `priority`, and `null` on a nullable field for a
 * Feedback that holds none.
 */
export type FeedbackListPosition = {
  value: Date | number | null;
  id: string;
};

type ListFeedbacksInput = {
  /** The Projects the caller may read: the list's whole scope. */
  projectIds: string[];
  /** Signs each Attachment's read for that many seconds; omitted, unsigned. */
  attachmentUrlExpiresIn?: number;
  statuses?: FeedbackStatus[];
  pageUrls?: string[];
  videoIds?: string[];
  reviewerIds?: string[];
  /** Omitted: Awaiting reply or not. */
  awaitingReply?: boolean;
  /** A Member id, or `null` for the Feedback assigned to nobody. */
  assigneeId?: string | null;
  /** Every one of these Labels must be on the Feedback. */
  labelIds?: string[];
  /** Stored Priorities, any of; `null` among them for no Priority. */
  priorities?: (number | null)[];
  /** Stored due dates, both exclusive: no due date matches neither. */
  dueBefore?: Date;
  dueAfter?: Date;
  sort: { field: FeedbackSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: FeedbackListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order: the sort
 * value strictly past it, or equal to it with the id past it, so rows sharing
 * a timestamp are neither skipped nor repeated. A `null` value sorts last in
 * both directions, so past a dated row come the undated ones too.
 */
function afterPosition(
  { field, direction }: ListFeedbacksInput["sort"],
  after: FeedbackListPosition,
): Prisma.FeedbackWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  if (after.value === null) {
    return { [field]: null, id: { [past]: after.id } };
  }
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
      ...(NULLABLE_SORT_FIELDS.includes(field) ? [{ [field]: null }] : []),
    ],
  };
}

/** A Feedback with no value for a nullable sort field comes last. */
function orderBy({ field, direction }: ListFeedbacksInput["sort"]) {
  return [
    NULLABLE_SORT_FIELDS.includes(field)
      ? { [field]: { sort: direction, nulls: "last" as const } }
      : { [field]: direction },
    { id: direction },
  ];
}

/** Any of the given Priorities, `null` standing for no Priority. */
function priorityCondition(
  priorities: (number | null)[],
): Prisma.FeedbackWhereInput {
  const levels = priorities.filter((priority) => priority !== null);
  return {
    OR: [
      ...(levels.length > 0 ? [{ priority: { in: levels } }] : []),
      ...(priorities.includes(null) ? [{ priority: null }] : []),
    ],
  };
}

/**
 * One page of Feedback in the given order, tie-broken by id, among the given
 * Projects only, each Feedback as the single read hands it out. `next` is the
 * position the following page starts after, `null` on the last page.
 */
export async function listFeedbacks(
  {
    projectIds,
    statuses,
    pageUrls,
    videoIds,
    reviewerIds,
    awaitingReply,
    assigneeId,
    labelIds,
    priorities,
    dueBefore,
    dueAfter,
    sort,
    after,
    limit,
    attachmentUrlExpiresIn,
  }: ListFeedbacksInput,
  db: typeof prisma = prisma,
) {
  // Conditions that may each carry an `OR` go under `AND` so none overwrites another.
  const and: Prisma.FeedbackWhereInput[] = [
    ...(labelIds ?? []).map((labelId) => ({ labels: { some: { labelId } } })),
    ...(priorities ? [priorityCondition(priorities)] : []),
    ...(dueBefore ? [{ dueDate: { lt: dueBefore } }] : []),
    ...(dueAfter ? [{ dueDate: { gt: dueAfter } }] : []),
    ...(after ? [afterPosition(sort, after)] : []),
  ];

  const rows = await db.feedback.findMany({
    where: {
      projectId: { in: projectIds },
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(pageUrls ? { pageUrl: { in: pageUrls } } : {}),
      ...(videoIds ? { videoId: { in: videoIds } } : {}),
      ...(reviewerIds ? { reviewerId: { in: reviewerIds } } : {}),
      ...(awaitingReply === undefined
        ? {}
        : { awaitingReplySince: awaitingReply ? { not: null } : null }),
      ...(assigneeId === undefined ? {} : { assigneeId }),
      ...(and.length > 0 ? { AND: and } : {}),
    },
    orderBy: orderBy(sort),
    // One row past the page tells whether another page follows.
    take: limit + 1,
    include: feedbackReadInclude,
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const instanceTranscribes = isTranscriptionEnabled();

  return {
    items: await Promise.all(
      page.map((row) =>
        toFeedbackRead(row, db, instanceTranscribes, {
          attachmentUrlExpiresIn,
        }),
      ),
    ),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListFeedbacksOutput = Awaited<ReturnType<typeof listFeedbacks>>;
