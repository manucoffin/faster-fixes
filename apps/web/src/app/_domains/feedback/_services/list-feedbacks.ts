import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import type { FeedbackStatus } from "../_types/feedback-status";
import { feedbackReadInclude, toFeedbackRead } from "./_feedback-read";

type FeedbackSortField = "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's sort value and id. */
type FeedbackListPosition = { value: Date; id: string };

type ListFeedbacksInput = {
  /** The Projects the caller may read: the list's whole scope. */
  projectIds: string[];
  statuses?: FeedbackStatus[];
  pageUrls?: string[];
  videoIds?: string[];
  sort: { field: FeedbackSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: FeedbackListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order: the sort
 * value strictly past it, or equal to it with the id past it, so rows sharing
 * a timestamp are neither skipped nor repeated.
 */
function afterPosition(
  { field, direction }: ListFeedbacksInput["sort"],
  after: FeedbackListPosition,
): Prisma.FeedbackWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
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
    sort,
    after,
    limit,
  }: ListFeedbacksInput,
  db: typeof prisma = prisma,
) {
  const rows = await db.feedback.findMany({
    where: {
      projectId: { in: projectIds },
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(pageUrls ? { pageUrl: { in: pageUrls } } : {}),
      ...(videoIds ? { videoId: { in: videoIds } } : {}),
      ...(after ? afterPosition(sort, after) : {}),
    },
    orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    include: feedbackReadInclude,
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const instanceTranscribes = isTranscriptionEnabled();

  return {
    items: await Promise.all(
      page.map((row) => toFeedbackRead(row, db, instanceTranscribes)),
    ),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListFeedbacksOutput = Awaited<ReturnType<typeof listFeedbacks>>;
