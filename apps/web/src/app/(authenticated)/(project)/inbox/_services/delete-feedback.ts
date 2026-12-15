import {
  attachmentsUnderFeedback,
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/app/_domains/feedback/_services/_attachment-files";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";
import { deleteAsset } from "@/server/storage/delete-asset";
import { prisma } from "@workspace/db";
import type { DeleteFeedbackInput } from "./delete-feedback.schema";

export async function deleteFeedback(
  { feedbackId, userId }: DeleteFeedbackInput & { userId: string },
  db: typeof prisma = prisma,
  deleteSnapshots: typeof deleteWebhookEventSnapshots = deleteWebhookEventSnapshots,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    include: {
      project: { select: { organizationId: true } },
      audioSegments: { select: { assetId: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  if (feedback.status !== "archived") {
    throw new BadRequestError(
      "Only archived feedback can be permanently deleted.",
    );
  }

  // Membership in the Feedback's Organization needs the loaded row, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const attachmentFiles = await findAttachmentFiles(
    db,
    attachmentsUnderFeedback({ id: feedbackId }),
  );

  const assetIds = [
    feedback.screenshotId,
    feedback.recordingId,
    ...feedback.audioSegments.map((segment) => segment.assetId),
    feedback.joinedAudioId,
  ];
  for (const assetId of assetIds) {
    if (assetId) await deleteAsset(assetId);
  }

  await db.$transaction(async (tx) => {
    await deleteSnapshots({ feedbackIds: [feedbackId] }, { db: tx });
    await tx.feedback.delete({ where: { id: feedbackId } });
  });
  await freeAttachmentFiles(attachmentFiles, db);

  return { id: feedbackId };
}
