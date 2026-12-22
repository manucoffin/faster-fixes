import { prisma } from "@workspace/db";

import { commentReadSelect, toCommentRead } from "./_comment-read";

type GetPublishedCommentInput = {
  commentId: string;
  /** The Organization of its Feedback, which a User author is tested against. */
  organizationId: string;
};

/**
 * One Comment as API v2 reads it, for a Webhook event: the same read as
 * `getComment`, its Attachments unsigned since a payload is stored and sent
 * again for days, with the author's columns as written, whose name is the
 * one of the time of writing. `null` when the Comment is gone.
 */
export async function getPublishedComment(
  { commentId, organizationId }: GetPublishedCommentInput,
  db: typeof prisma = prisma,
) {
  const row = await db.comment.findUnique({
    where: { id: commentId },
    select: commentReadSelect(organizationId),
  });
  if (!row) return null;

  return {
    comment: await toCommentRead(row, null),
    authorColumns: {
      kind: row.authorKind,
      userId: row.authorUserId,
      reviewerId: row.authorReviewerId,
      tokenId: row.authorTokenId,
      name: row.authorName,
      clientName: row.authorClientName,
    },
  };
}

export type GetPublishedCommentOutput = Awaited<
  ReturnType<typeof getPublishedComment>
>;
