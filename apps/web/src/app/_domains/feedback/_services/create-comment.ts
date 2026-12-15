import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { commentBodyError } from "../_helpers/comment-visibility";
import type { ActorOf } from "../_types/actor";
import { answerAwaitingReply } from "./_awaiting-reply";
import type { CreateCommentInput } from "./create-comment.schema";

/**
 * Adds a Comment under a Feedback, an Internal note or a Reply, whatever its
 * Status, Archived included, and never changes that Status. A Reply is
 * accepted under an imported Feedback too, though its Reviewer reads it in the
 * Widget only. The author is the Member writing it; the copy of
 * their name keeps the Comment readable once they are gone. A Reply answers
 * the Reviewer and ends Awaiting reply in the same transaction; an Internal
 * note never touches it.
 */
export async function createComment(
  {
    feedbackId,
    body,
    visibility,
    actor,
  }: CreateCommentInput & { actor: ActorOf<"user"> },
  db: typeof prisma = prisma,
) {
  const bodyError = commentBodyError(body);
  if (bodyError) throw new BadRequestError(bodyError);

  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { project: { select: { organizationId: true } } },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  const membership = await db.member.findFirst({
    where: {
      organizationId: feedback.project.organizationId,
      userId: actor.userId,
    },
    select: { user: { select: { name: true, email: true } } },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  return db.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: {
        feedbackId,
        visibility,
        body,
        authorKind: "user",
        authorUserId: actor.userId,
        authorName: membership.user.name || membership.user.email,
      },
      select: { id: true, createdAt: true },
    });

    if (visibility === "reviewer") {
      await answerAwaitingReply(tx, { feedbackId, at: comment.createdAt });
    }

    return { id: comment.id };
  });
}
