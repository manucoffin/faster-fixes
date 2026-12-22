import { BadRequestError, ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import { AttachmentNotAttachableError } from "../_helpers/attachment-refusal";
import { ATTACHMENTS_PER_PARENT } from "../_helpers/attachment-types";
import { canEditComment } from "../_helpers/comment-permissions";
import { commentBodyError } from "../_helpers/comment-visibility";
import { assertAttachable, attachAttachments } from "./_attachment-attach";
import { freeAttachmentFiles } from "@/server/storage/attachment-files";
import { type CommentEditor, findCommentForEditor } from "./_comment-writer";

type UpdateCommentChanges = {
  commentId: string;
  /** The new body; left out, the body stays. */
  body?: string;
  /**
   * The whole list of the Comment's Attachments after the edit; left out, the
   * list stays. Ids already on it stay, new ones are attached, and those left
   * out are deleted for good.
   */
  attachmentIds?: string[];
};

/**
 * Edits a Comment, for its author only: the Member who wrote it, or the exact
 * API token it was written through. The result must still have a body or an
 * Attachment. Each Attachment removed writes a `feedback.attachment_removed`
 * entry in the same transaction; one added writes nothing. The edit is marked
 * by `editedAt` and keeps no history; the visibility never changes.
 */
export async function updateComment(
  {
    commentId,
    body,
    attachmentIds,
    ...target
  }: UpdateCommentChanges & CommentEditor,
  db: typeof prisma = prisma,
) {
  const { comment, editor } = await findCommentForEditor(db, commentId, target);

  if (!canEditComment(comment, editor.actor)) {
    throw new ForbiddenError("Only the author can edit this comment.");
  }

  const organizationId = comment.feedback.project.organizationId;
  const stored = await db.attachment.findMany({
    where: { commentId },
    select: { id: true, organizationId: true, assetId: true, filename: true },
  });
  const nextIds = attachmentIds ?? stored.map((attachment) => attachment.id);
  if (nextIds.length > ATTACHMENTS_PER_PARENT) {
    throw new BadRequestError(
      `You can attach up to ${ATTACHMENTS_PER_PARENT} files.`,
    );
  }

  const nextBody = body ?? comment.body;
  const bodyError = commentBodyError(nextBody, nextIds.length);
  if (bodyError) throw new BadRequestError(bodyError);

  const storedIds = new Set(stored.map((attachment) => attachment.id));
  const removed = stored.filter(
    (attachment) => !nextIds.includes(attachment.id),
  );
  const added = nextIds.filter((id) => !storedIds.has(id));
  const attaching = {
    attachmentIds: added,
    uploader: editor.actor,
    organizationId,
  };
  await assertAttachable(db, attaching).catch((error: unknown) => {
    throw atIndexOfList(error, nextIds, storedIds);
  });
  assertNoRepeat(nextIds);

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.comment.update({
      where: { id: commentId },
      data: { body: nextBody, editedAt: new Date() },
      select: { id: true },
    });

    await attachAttachments(tx, { ...attaching, parent: { commentId } });

    if (removed.length > 0) {
      await tx.attachment.deleteMany({
        where: {
          id: { in: removed.map((attachment) => attachment.id) },
          commentId,
        },
      });
      await tx.activityEntry.createMany({
        data: removed.map((attachment) => ({
          feedbackId: comment.feedbackId,
          ...toActivityEntryRow(
            "feedback.attachment_removed",
            { filename: attachment.filename, parent: "comment" },
            editor.actor,
            editor.name,
          ),
        })),
      });
    }

    return row;
  });

  await freeAttachmentFiles(removed, db);

  return updated;
}

/** An id of the added ones refused, pointed at its place in the whole list. */
function atIndexOfList(error: unknown, list: string[], storedIds: Set<string>) {
  if (!(error instanceof AttachmentNotAttachableError)) return error;
  const addedPositions = list.flatMap((id, at) =>
    storedIds.has(id) ? [] : [at],
  );
  return new AttachmentNotAttachableError(
    error.reason,
    addedPositions[error.index] ?? error.index,
  );
}

/** An id already on the Comment named twice is attached once. */
function assertNoRepeat(list: string[]) {
  const index = list.findIndex((id, at) => list.indexOf(id) !== at);
  if (index !== -1) {
    throw new AttachmentNotAttachableError(
      "attachment_already_attached",
      index,
    );
  }
}
