import { type ActorOf, toActivityEntryRow } from "@/app/_domains/feedback";
import { freeAttachmentFiles } from "@/server/storage/attachment-files";
import { removeFeedbackAttachments } from "@/app/_domains/feedback/_services/_attachment-remove";
import {
  announceFeedbackUpdate,
  type FeedbackUpdate,
} from "@/app/_domains/feedback/_services/_announce-feedback-update";
import { prisma } from "@workspace/db";

type UpdateFeedbackInput = {
  feedbackId: string;
  description: string;
  /** Attachments of the Feedback itself to remove for good. */
  removeAttachmentIds?: string[];
  actor: ActorOf<"reviewer">;
  /** The Reviewer's name, kept on the Activity entries. */
  actorName: string;
};

/**
 * Edits a Feedback the widget already resolved through `getReviewerFeedback`,
 * so this write applies no access rule of its own: it rewrites the
 * Description and removes Attachments, nothing can be added. A changed
 * Description records `feedback.description_edited`, the fact only, and each
 * removed Attachment `feedback.attachment_removed`, in the same transaction;
 * the same text records nothing. A changed Description is announced for
 * `feedback.updated`; a removed Attachment is not.
 */
export async function updateFeedback(
  {
    feedbackId,
    description,
    removeAttachmentIds = [],
    actor,
    actorName,
  }: UpdateFeedbackInput,
  db: typeof prisma = prisma,
  announceUpdate: (
    data: FeedbackUpdate,
  ) => Promise<unknown> = announceFeedbackUpdate,
) {
  const {
    row: updated,
    removed,
    descriptionEdited,
  } = await db.$transaction(async (tx) => {
    const previous = await tx.feedback.findUnique({
      where: { id: feedbackId },
      select: { description: true },
    });
    const removed = await removeFeedbackAttachments(tx, {
      feedbackId,
      attachmentIds: removeAttachmentIds,
      actor,
      actorName,
    });
    const row = await tx.feedback.update({
      where: { id: feedbackId },
      data: { description },
    });
    const descriptionEdited =
      previous !== null && previous.description !== description;
    if (descriptionEdited) {
      await tx.activityEntry.create({
        data: {
          feedbackId,
          ...toActivityEntryRow(
            "feedback.description_edited",
            {},
            actor,
            actorName,
          ),
        },
      });
    }
    return { row, removed, descriptionEdited };
  });

  await freeAttachmentFiles(removed, db);

  if (descriptionEdited) {
    // The write is done: a lost announcement never fails it.
    await announceUpdate({
      feedbackId,
      changedBy: { ...actor, name: actorName },
      changes: { description: true },
    }).catch(() => {});
  }

  return {
    id: updated.id,
    // The Widget reads the Description as `comment` (`@fasterfixes/core`).
    comment: updated.description,
    updatedAt: updated.updatedAt,
  };
}

export type UpdateFeedbackOutput = Awaited<ReturnType<typeof updateFeedback>>;
