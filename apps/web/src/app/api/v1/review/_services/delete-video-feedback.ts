import {
  attachmentsUnderFeedback,
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/app/_domains/feedback/_services/_attachment-files";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";
import { deleteAsset } from "@/server/storage/delete-asset";
import { prisma } from "@workspace/db";

/**
 * Removes a Feedback the route already resolved through
 * `findOwnNewVideoFeedback`. Unlike the dashboard, which deletes archived
 * Feedback only, this is a Reviewer withdrawing their own new Feedback.
 */
export async function deleteVideoFeedback({
  feedbackId,
}: {
  feedbackId: string;
}) {
  const attachmentFiles = await findAttachmentFiles(
    prisma,
    attachmentsUnderFeedback({ id: feedbackId }),
  );

  const feedback = await prisma.$transaction(async (tx) => {
    await deleteWebhookEventSnapshots(
      { feedbackIds: [feedbackId] },
      { db: tx },
    );
    return tx.feedback.delete({
      where: { id: feedbackId },
      select: { screenshotId: true },
    });
  });

  // The relation only nulls the reference, so the Screenshot Asset and its
  // stored object would outlive the Feedback.
  if (feedback.screenshotId) {
    await deleteAsset(feedback.screenshotId);
  }
  await freeAttachmentFiles(attachmentFiles);
}
