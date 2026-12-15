import { NotFoundError } from "@/server/errors/domain-errors";
import {
  attachmentsUnderFeedback,
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/server/storage/attachment-files";
import { deleteAssets } from "@/server/storage/delete-assets";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "./_reviewer-writer";
import type { DeleteReviewerInput } from "./delete-reviewer.schema";

/**
 * Clears the snapshots of the Webhook events about the deleted Feedback and
 * fails their Deliveries under way, in the deletion's transaction. The
 * Webhooks domain owns it, so the caller passes it in.
 */
type DeleteReviewerWebhookSnapshots = (
  about: { feedbackIds: string[] },
  options: { db: Prisma.TransactionClient },
) => Promise<void>;

/**
 * Deletes a Reviewer with their Feedback, Comments and files: the
 * Screenshots, the Recordings with their audio segments and joined audio,
 * and the Attachments. No Webhook event is published for what goes with
 * them, and Issues already mirrored to a Tracker stay as they are. Deleting
 * an active Reviewer is allowed: the dashboard asks for a deactivation first,
 * the service does not.
 */
export async function deleteReviewer(
  { reviewerId, ...writer }: DeleteReviewerInput & ReviewerWriter,
  {
    deleteWebhookSnapshots,
    db = prisma,
  }: {
    deleteWebhookSnapshots: DeleteReviewerWebhookSnapshots;
    db?: typeof prisma;
  },
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { projectId: true },
  });

  if (!reviewer) throw new NotFoundError("Reviewer not found.");

  await authorizeReviewerWrite(db, reviewer.projectId, writer);

  // The cascades only null each Asset reference or drop the audio segment
  // rows, so the files are collected first and freed once the Reviewer is gone.
  const feedbacks = await db.feedback.findMany({
    where: { reviewerId },
    select: {
      id: true,
      screenshotId: true,
      recordingId: true,
      audioSegments: { select: { assetId: true } },
      joinedAudioId: true,
    },
  });

  // The Reviewer's Feedback, Replies and uploads not yet attached all
  // cascade with the row.
  const attachmentFiles = await findAttachmentFiles(db, {
    OR: [
      attachmentsUnderFeedback({ reviewerId }),
      { comment: { authorReviewerId: reviewerId } },
      { uploaderReviewerId: reviewerId },
    ],
  });

  await db.$transaction(async (tx) => {
    await deleteWebhookSnapshots(
      { feedbackIds: feedbacks.map((feedback) => feedback.id) },
      { db: tx },
    );
    await tx.reviewer.delete({ where: { id: reviewerId } });
  });

  await deleteAssets(
    feedbacks
      .flatMap(
        ({ screenshotId, recordingId, audioSegments, joinedAudioId }) => [
          screenshotId,
          recordingId,
          ...audioSegments.map((segment) => segment.assetId),
          joinedAudioId,
        ],
      )
      .filter((id): id is string => id !== null),
  );

  await freeAttachmentFiles(attachmentFiles, db);

  return { id: reviewerId };
}

export type DeleteReviewerOutput = Awaited<ReturnType<typeof deleteReviewer>>;
