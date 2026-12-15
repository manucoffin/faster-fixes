import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import type { ActorOf } from "../_types/actor";
import { toActivityEntryRow } from "../_helpers/activity-actor";
import { CommentWouldBeEmptyError } from "../_helpers/attachment-refusal";
import { freeAttachmentFiles } from "./_attachment-files";
import { isUploadedBy } from "./_attachment-read";
import { readTokenName } from "./_comment-writer";

type DeleteAttachmentInput = {
  attachmentId: string;
  organizationId: string;
  actor: ActorOf<"api">;
  /** The Projects the token covers: outside them an Attachment is missing. */
  projectIds: string[];
  /** Whether the token writes the Feedback and the Comments of those Projects. */
  writes: { feedbacks: boolean; comments: boolean };
};

/**
 * Removes one Attachment for good and frees its file. One of a Comment is
 * removed by whoever writes Comments, one of a Feedback by whoever writes
 * Feedback, within the Projects covered, and an unattached one by its
 * uploader alone; to anyone else it does not exist. The last Attachment of a
 * Comment with no body stays: the Comment is deleted instead. Removing an
 * attached one writes a `feedback.attachment_removed` entry in the same
 * transaction.
 */
export async function deleteAttachment(
  {
    attachmentId,
    organizationId,
    actor,
    projectIds,
    writes,
  }: DeleteAttachmentInput,
  db: typeof prisma = prisma,
) {
  const row = await db.attachment.findFirst({
    where: { id: attachmentId, organizationId },
    select: {
      id: true,
      organizationId: true,
      assetId: true,
      filename: true,
      feedbackId: true,
      commentId: true,
      uploaderKind: true,
      uploaderUserId: true,
      uploaderReviewerId: true,
      uploaderTokenId: true,
      feedback: { select: { projectId: true } },
      comment: {
        select: {
          feedbackId: true,
          body: true,
          feedback: { select: { projectId: true } },
        },
      },
    },
  });
  if (!row || !isRemovable(row, { actor, projectIds, writes })) {
    throw new NotFoundError("Attachment not found.");
  }

  const parentFeedbackId = row.feedbackId ?? row.comment?.feedbackId ?? null;
  const entry =
    parentFeedbackId === null
      ? null
      : toActivityEntryRow(
          "feedback.attachment_removed",
          {
            filename: row.filename,
            parent: row.comment ? "comment" : "feedback",
          },
          actor,
          await readTokenName(db, actor.apiTokenId),
        );

  await db.$transaction(async (tx) => {
    if (row.comment && row.commentId && row.comment.body.trim() === "") {
      const left = await tx.attachment.count({
        where: { commentId: row.commentId },
      });
      if (left <= 1) throw new CommentWouldBeEmptyError();
    }

    // Guarded by the parent read: one attached since the read is not removed
    // as an unattached one.
    const { count } = await tx.attachment.deleteMany({
      where: {
        id: row.id,
        feedbackId: row.feedbackId,
        commentId: row.commentId,
      },
    });
    if (count === 0) throw new NotFoundError("Attachment not found.");

    if (entry && parentFeedbackId) {
      await tx.activityEntry.create({
        data: { feedbackId: parentFeedbackId, ...entry },
      });
    }
  });

  await freeAttachmentFiles([row], db);
}

function isRemovable(
  row: {
    feedback: { projectId: string } | null;
    comment: { feedback: { projectId: string } } | null;
  } & Parameters<typeof isUploadedBy>[0],
  {
    actor,
    projectIds,
    writes,
  }: Pick<DeleteAttachmentInput, "actor" | "projectIds" | "writes">,
) {
  if (row.comment) {
    return (
      writes.comments && projectIds.includes(row.comment.feedback.projectId)
    );
  }
  if (row.feedback) {
    return writes.feedbacks && projectIds.includes(row.feedback.projectId);
  }
  return isUploadedBy(row, actor);
}
