import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import { canDeleteComment } from "../_helpers/comment-permissions";
import {
  CommentAuthorKindEnum,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";
import type { ActorOf } from "../_types/actor";
import { recheckAwaitingReplyAfterDeletion } from "./_awaiting-reply";
import type { DeleteCommentInput } from "./delete-comment.schema";

/**
 * Removes a Comment for good, with no tombstone, for its author or an `owner`
 * or `admin` of the Organization. The `feedback.comment_deleted` entry is
 * written in the same transaction and carries the Comment's visibility and
 * author, never its text. Removing a Reply of the Reviewer moves or ends
 * Awaiting reply in that transaction; removing one of the team restarts
 * nothing.
 */
export async function deleteComment(
  { commentId, actor }: DeleteCommentInput & { actor: ActorOf<"user"> },
  db: typeof prisma = prisma,
) {
  const comment = await db.comment.findUnique({
    where: { id: commentId },
    select: {
      feedbackId: true,
      visibility: true,
      authorKind: true,
      authorUserId: true,
      authorReviewerId: true,
      authorTokenId: true,
      authorName: true,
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
    select: { role: true, user: { select: { name: true, email: true } } },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  if (
    !canDeleteComment(comment, {
      userId: actor.userId,
      role: membership.role,
    })
  ) {
    throw new ForbiddenError(
      "Only the author, an owner or an admin can delete this comment.",
    );
  }

  const entry = toActivityEntryRow(
    "feedback.comment_deleted",
    {
      visibility: CommentVisibilityEnum.parse(comment.visibility),
      author: {
        kind: CommentAuthorKindEnum.parse(comment.authorKind),
        id:
          comment.authorUserId ??
          comment.authorReviewerId ??
          comment.authorTokenId,
        name: comment.authorName,
      },
    },
    actor,
    membership.user.name || membership.user.email,
  );

  await db.$transaction(async (tx) => {
    // A Comment deleted since the read deletes nothing and records nothing.
    const { count } = await tx.comment.deleteMany({ where: { id: commentId } });
    if (count === 0) throw new NotFoundError("Comment not found.");

    await tx.activityEntry.create({
      data: { feedbackId: comment.feedbackId, ...entry },
    });

    if (comment.authorKind === "reviewer") {
      await recheckAwaitingReplyAfterDeletion(tx, {
        feedbackId: comment.feedbackId,
      });
    }
  });

  return { id: commentId };
}
