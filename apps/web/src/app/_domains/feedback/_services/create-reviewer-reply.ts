import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { commentBodyError } from "../_helpers/comment-visibility";
import type { ActorOf } from "../_types/actor";
import { startAwaitingReply } from "./_awaiting-reply";

/**
 * Adds a Reply written by a Reviewer under a Feedback. A Reviewer's Comment
 * is always a Reply, and only the Feedback's own Reviewer writes as a
 * Reviewer. Whatever the Status, and never changing it. The Reply puts the
 * Feedback in the Awaiting reply state in the same transaction, Archived and
 * `resolved` included.
 */
export async function createReviewerReply(
  {
    feedbackId,
    body,
    actor,
  }: { feedbackId: string; body: string; actor: ActorOf<"reviewer"> },
  db: typeof prisma = prisma,
) {
  const bodyError = commentBodyError(body);
  if (bodyError) throw new BadRequestError(bodyError);

  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { reviewer: { select: { id: true, name: true } } },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  if (feedback.reviewer.id !== actor.reviewerId) {
    throw new ForbiddenError("Only the Reviewer of this Feedback can reply.");
  }

  return db.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: {
        feedbackId,
        visibility: "reviewer",
        body,
        authorKind: "reviewer",
        authorReviewerId: actor.reviewerId,
        authorName: feedback.reviewer.name,
      },
      select: { id: true, createdAt: true },
    });

    await startAwaitingReply(tx, { feedbackId, replyAt: comment.createdAt });

    return { id: comment.id, createdAt: comment.createdAt };
  });
}
