import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import type { FeedbackStatus } from "../_types/feedback-status";
import { feedbackReadInclude, toFeedbackRead } from "./_feedback-read";

type FeedbackSortField = "createdAt" | "updatedAt" | "awaitingReplySince";
type SortDirection = "asc" | "desc";

/**
 * Where the previous page stopped: the last row's sort value and id. The
 * value is `null` only on `awaitingReplySince`, for a Feedback not Awaiting
 * reply.
 */
type FeedbackListPosition = { value: Date | null; id: string };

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
      ...(field === "awaitingReplySince" ? [{ [field]: null }] : []),
    ],
  };
}

/** Sorted on Awaiting reply, a Feedback not Awaiting reply comes last. */
function orderBy({ field, direction }: ListFeedbacksInput["sort"]) {
  return [
    field === "awaitingReplySince"
      ? { [field]: { sort: direction, nulls: "last" as const } }
      : { [field]: direction },
    { id: direction },
  ];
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
    sort,
    after,
    limit,
    attachmentUrlExpiresIn,
  }: ListFeedbacksInput,
  db: typeof prisma = prisma,
) {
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
      ...(after ? afterPosition(sort, after) : {}),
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
        toFeedbackRead(row, db, instanceTranscribes, attachmentUrlExpiresIn),
      ),
    ),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListFeedbacksOutput = Awaited<ReturnType<typeof listFeedbacks>>;
