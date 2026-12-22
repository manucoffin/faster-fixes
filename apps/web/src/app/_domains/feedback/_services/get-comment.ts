import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { commentReadSelect, toCommentRead } from "./_comment-read";

type GetCommentInput = {
  feedbackId: string;
  commentId: string;
  /** The Projects the caller may read: the read's whole scope. */
  projectIds: string[];
  organizationId: string;
  /** How long the signed reads of its Attachments last, in seconds. */
  attachmentUrlExpiresIn: number;
};

/**
 * One Comment of a Feedback the caller covers, either visibility. A Comment
 * of another Feedback answers as a missing one.
 */
export async function getComment(
  {
    feedbackId,
    commentId,
    projectIds,
    organizationId,
    attachmentUrlExpiresIn,
  }: GetCommentInput,
  db: typeof prisma = prisma,
) {
  const comment = await db.comment.findFirst({
    where: {
      id: commentId,
      feedbackId,
      feedback: { projectId: { in: projectIds } },
    },
    select: commentReadSelect(organizationId),
  });

  if (!comment) {
    throw new NotFoundError("Comment not found.");
  }

  return toCommentRead(comment, attachmentUrlExpiresIn);
}

export type GetCommentOutput = Awaited<ReturnType<typeof getComment>>;
