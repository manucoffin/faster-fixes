import { type ActorOf, toActivityEntryRow } from "@/app/_domains/feedback";
import { freeAttachmentFiles } from "@/app/_domains/feedback/_services/_attachment-files";
import { removeFeedbackAttachments } from "@/app/_domains/feedback/_services/_attachment-remove";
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
 * the same text records nothing.
 */
export async function updateFeedback({
  feedbackId,
  description,
  removeAttachmentIds = [],
  actor,
  actorName,
}: UpdateFeedbackInput) {
  const { row: updated, removed } = await prisma.$transaction(async (tx) => {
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
    if (previous && previous.description !== description) {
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
    return { row, removed };
  });

  await freeAttachmentFiles(removed);

  return {
    id: updated.id,
    // The Widget reads the Description as `comment` (`@fasterfixes/core`).
    comment: updated.description,
    updatedAt: updated.updatedAt,
  };
}

export type UpdateFeedbackOutput = Awaited<ReturnType<typeof updateFeedback>>;
