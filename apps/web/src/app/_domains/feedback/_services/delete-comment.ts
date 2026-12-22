import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import { canDeleteComment } from "../_helpers/comment-permissions";
import {
  CommentAuthorKindEnum,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";
import {
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/server/storage/attachment-files";
import { recheckAwaitingReplyAfterDeletion } from "./_awaiting-reply";
import { type CommentEditor, findCommentForEditor } from "./_comment-writer";
import type { DeleteCommentInput } from "./delete-comment.schema";

/**
 * Removes a Comment for good, with no tombstone, for its author, an `owner`
 * or `admin` of the Organization, or an API token covering its Project. The `feedback.comment_deleted` entry is
 * written in the same transaction and carries the Comment's visibility and
 * author, never its text. Removing a Reply of the Reviewer moves or ends
 * Awaiting reply in that transaction; removing one of the team restarts
 * nothing.
 */
export async function deleteComment(
  { commentId, ...target }: DeleteCommentInput & CommentEditor,
  db: typeof prisma = prisma,
) {
  const { comment, editor } = await findCommentForEditor(db, commentId, target);

  if (!canDeleteComment(comment, editor)) {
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
        ...(comment.authorClientName && {
          clientName: comment.authorClientName,
        }),
      },
    },
    editor.actor,
    editor.name,
  );

  const attachmentFiles = await findAttachmentFiles(db, { commentId });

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

  await freeAttachmentFiles(attachmentFiles, db);

  return { id: commentId };
}
