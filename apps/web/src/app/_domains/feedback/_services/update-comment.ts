import { BadRequestError, ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { canEditComment } from "../_helpers/comment-permissions";
import { commentBodyError } from "../_helpers/comment-visibility";
import { type CommentEditor, findCommentForEditor } from "./_comment-writer";
import type { UpdateCommentInput } from "./update-comment.schema";

/**
 * Replaces the body of a Comment, for its author only: the Member who wrote
 * it, or the exact API token it was written through. The edit is marked by
 * `editedAt` and keeps no history; the visibility never changes.
 */
export async function updateComment(
  { commentId, body, ...editor }: UpdateCommentInput & CommentEditor,
  db: typeof prisma = prisma,
) {
  const bodyError = commentBodyError(body);
  if (bodyError) throw new BadRequestError(bodyError);

  const { comment } = await findCommentForEditor(db, commentId, editor);

  if (!canEditComment(comment, editor.actor)) {
    throw new ForbiddenError("Only the author can edit this comment.");
  }

  return db.comment.update({
    where: { id: commentId },
    data: { body, editedAt: new Date() },
    select: { id: true },
  });
}
