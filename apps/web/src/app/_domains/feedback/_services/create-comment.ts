import { BadRequestError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { commentBodyError } from "../_helpers/comment-visibility";
import { answerAwaitingReply } from "./_awaiting-reply";
import { authorizeFeedbackWrite, type CommentWriter } from "./_comment-writer";
import type { CreateCommentInput } from "./create-comment.schema";

/**
 * Adds a Comment under a Feedback, an Internal note or a Reply, whatever its
 * Status, Archived included, and never changes that Status. A Reply is
 * accepted under an imported Feedback too, though its Reviewer reads it in the
 * Widget only. The author is the Member or the API token writing it; the copy
 * of its name keeps the Comment readable once it is gone. A Reply answers the
 * Reviewer and ends Awaiting reply in the same transaction; an Internal note
 * never touches it.
 */
export async function createComment(
  {
    feedbackId,
    body,
    visibility,
    ...writer
  }: CreateCommentInput & CommentWriter,
  db: typeof prisma = prisma,
) {
  const bodyError = commentBodyError(body);
  if (bodyError) throw new BadRequestError(bodyError);

  const { name } = await authorizeFeedbackWrite(db, feedbackId, writer);
  const { actor } = writer;

  return db.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: {
        feedbackId,
        visibility,
        body,
        authorKind: actor.kind,
        authorUserId: actor.kind === "user" ? actor.userId : null,
        authorTokenId: actor.kind === "api" ? actor.apiTokenId : null,
        authorName: name,
      },
      select: { id: true, createdAt: true },
    });

    if (visibility === "reviewer") {
      await answerAwaitingReply(tx, { feedbackId, at: comment.createdAt });
    }

    return { id: comment.id };
  });
}
