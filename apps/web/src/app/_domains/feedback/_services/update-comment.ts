import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { canEditComment } from "../_helpers/comment-permissions";
import { commentBodyError } from "../_helpers/comment-visibility";
import type { ActorOf } from "../_types/actor";
import type { UpdateCommentInput } from "./update-comment.schema";

/**
 * Replaces the body of a Comment, for its author only. The edit is marked by
 * `editedAt` and keeps no history; the visibility never changes.
 */
export async function updateComment(
  { commentId, body, actor }: UpdateCommentInput & { actor: ActorOf<"user"> },
  db: typeof prisma = prisma,
) {
  const bodyError = commentBodyError(body);
  if (bodyError) throw new BadRequestError(bodyError);

  const comment = await db.comment.findUnique({
    where: { id: commentId },
    select: {
      authorKind: true,
      authorUserId: true,
      feedback: { select: { project: { select: { organizationId: true } } } },
    },
  });

  if (!comment) {
    throw new NotFoundError("Comment not found.");
  }

  const membership = await db.member.findFirst({
    where: {
      organizationId: comment.feedback.project.organizationId,
      userId: actor.userId,
    },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  if (!canEditComment(comment, actor.userId)) {
    throw new ForbiddenError("Only the author can edit this comment.");
  }

  return db.comment.update({
    where: { id: commentId },
    data: { body, editedAt: new Date() },
    select: { id: true },
  });
}
