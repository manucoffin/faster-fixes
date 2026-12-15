import {
  attachmentsUnderFeedback,
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/app/_domains/feedback/_services/_attachment-files";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";
import { deleteAsset } from "@/server/storage/delete-asset";
import { prisma } from "@workspace/db";

type DeleteFeedbackInput = {
  feedbackId: string;
};

/**
 * Removes a Feedback the widget already resolved through `getReviewerFeedback`,
 * so this write applies no access rule of its own.
 */
export async function deleteFeedback({ feedbackId }: DeleteFeedbackInput) {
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
      include: { audioSegments: { select: { assetId: true } } },
    });
  });

  // The relations only null the references or drop the segment rows, so the
  // screenshot, Recording, audio segment and joined audio Assets and their
  // stored objects would outlive the Feedback. The transcript cascades.
  const assetIds = [
    feedback.screenshotId,
    feedback.recordingId,
    ...feedback.audioSegments.map((segment) => segment.assetId),
    feedback.joinedAudioId,
  ];
  for (const assetId of assetIds) {
    if (assetId) await deleteAsset(assetId);
  }
  await freeAttachmentFiles(attachmentFiles);
}
