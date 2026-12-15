import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import type { CommentRead } from "./_comment-read";
import { commentReadSelect, toCommentRead } from "./_comment-read";

type CommentSortField = "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

/** Where the previous page stopped: the last row's sort value and id. */
type CommentListPosition = { value: Date; id: string };

type ListCommentsInput = {
  feedbackId: string;
  /** The Projects the caller may read: the list's whole scope. */
  projectIds: string[];
  organizationId: string;
  /** How long the signed reads of the Attachments last, in seconds. */
  attachmentUrlExpiresIn: number;
  /** Omitted: both visibilities. */
  visibility?: CommentRead["visibility"];
  sort: { field: CommentSortField; direction: SortDirection };
  /** `null` for the first page. */
  after: CommentListPosition | null;
  limit: number;
};

/**
 * Keyset condition for the rows after `after` in the list's order, ties on
 * the sort value broken by id so none is skipped or repeated.
 */
function afterPosition(
  { field, direction }: ListCommentsInput["sort"],
  after: CommentListPosition,
): Prisma.CommentWhereInput {
  const past = direction === "desc" ? "lt" : "gt";
  return {
    OR: [
      { [field]: { [past]: after.value } },
      { [field]: after.value, id: { [past]: after.id } },
    ],
  };
}

/**
 * One page of the Comments of a Feedback the caller covers, in the given
 * order tie-broken by id. `next` is the position the following page starts
 * after, `null` on the last page. A Feedback outside the coverage answers as
 * a missing one.
 */
export async function listComments(
  {
    feedbackId,
    projectIds,
    organizationId,
    attachmentUrlExpiresIn,
    visibility,
    sort,
    after,
    limit,
  }: ListCommentsInput,
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findFirst({
    where: { id: feedbackId, projectId: { in: projectIds } },
    select: { id: true },
  });

  if (!feedback) {
    // No period: this copy is the published API contract of a Feedback read.
    throw new NotFoundError("Feedback not found");
  }

  const rows = await db.comment.findMany({
    where: {
      feedbackId,
      ...(visibility ? { visibility } : {}),
      ...(after ? afterPosition(sort, after) : {}),
    },
    orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
    // One row past the page tells whether another page follows.
    take: limit + 1,
    select: commentReadSelect(organizationId),
  });

  const page = rows.slice(0, limit);
  const last = page.at(-1);

  return {
    items: await Promise.all(
      page.map((row) => toCommentRead(row, attachmentUrlExpiresIn)),
    ),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListCommentsOutput = Awaited<ReturnType<typeof listComments>>;
