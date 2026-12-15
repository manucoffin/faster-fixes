import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { COMMENT_BODY_MAX_LENGTH } from "../_helpers/comment-visibility";
import type { ActorOf } from "../_types/actor";
import type { CommentVisibility } from "../_types/comment-visibility";
import type { CreateCommentInput } from "./create-comment.schema";

/**
 * Adds a Comment under a Feedback, whatever its Status, Archived included, and
 * never changes that Status. The author is the Member writing it; the copy of
 * their name keeps the Comment readable once they are gone.
 */
export async function createComment(
  {
    feedbackId,
    body,
    visibility,
    actor,
  }: CreateCommentInput & {
    visibility: CommentVisibility;
    actor: ActorOf<"user">;
  },
  db: typeof prisma = prisma,
) {
  // Checked here as well as in the schema, so every transport shares the rule.
  if (body.trim().length === 0) {
    throw new BadRequestError("Write a comment first.");
  }
  if (body.length > COMMENT_BODY_MAX_LENGTH) {
    throw new BadRequestError("A comment is 10,000 characters at most.");
  }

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

  const comment = await db.comment.create({
    data: {
      feedbackId,
      visibility,
      body,
      authorKind: "user",
      authorUserId: actor.userId,
      authorName: membership.user.name || membership.user.email,
    },
    select: { id: true },
  });

  return comment;
}
