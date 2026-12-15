import {
  attachmentsUnderFeedback,
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/app/_domains/feedback/_services/_attachment-files";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";
import { deleteAssets } from "@/server/storage/delete-assets";
import { prisma } from "@workspace/db";
import type { DeleteFeedbacksInput } from "./delete-feedbacks.schema";

export async function deleteFeedbacks(
  { projectId, feedbackIds, userId }: DeleteFeedbacksInput & { userId: string },
  db: typeof prisma = prisma,
  deleteSnapshots: typeof deleteWebhookEventSnapshots = deleteWebhookEventSnapshots,
) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });

  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  // Membership in the Project's Organization needs the loaded Project, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: { organizationId: project.organizationId, userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const requested = new Set(feedbackIds).size;

  // Ids outside the Project or no longer Archived are skipped rather than
  // refused: a teammate may restore part of a selection while it is confirmed.
  const where = { id: { in: feedbackIds }, projectId, status: "archived" };

  const candidates = await db.feedback.findMany({
    where,
    select: {
      id: true,
      screenshotId: true,
      recordingId: true,
      audioSegments: { select: { assetId: true } },
      joinedAudioId: true,
    },
  });

  if (candidates.length === 0) {
    return { deleted: 0, requested };
  }

  const attachmentFiles = await findAttachmentFiles(
    db,
    attachmentsUnderFeedback({
      id: { in: candidates.map((feedback) => feedback.id) },
    }),
  );

  const { count: deleted } = await db.$transaction(async (tx) => {
    await deleteSnapshots(
      { feedbackIds: candidates.map((feedback) => feedback.id) },
      { db: tx },
    );
    return tx.feedback.deleteMany({ where });
  });

  const assetIds = candidates
    .flatMap((f) => [
      f.screenshotId,
      f.recordingId,
      ...f.audioSegments.map((segment) => segment.assetId),
      f.joinedAudioId,
    ])
    .filter((id): id is string => id !== null);

  if (assetIds.length > 0) {
    // A row restored between the read and the delete still references its
    // screenshot, Recording, audio segments and joined audio, so only the
    // Assets no Feedback points to anymore are freed.
    const orphaned = await db.asset.findMany({
      where: {
        id: { in: assetIds },
        feedbackScreenshots: { none: {} },
        feedbackRecordings: { none: {} },
        feedbackAudio: { none: {} },
        feedbackJoinedAudio: { none: {} },
      },
      select: { id: true },
    });
    await deleteAssets(orphaned.map((asset) => asset.id));
  }

  // A Feedback restored since the read keeps its Attachments, and
  // `freeAttachmentFiles` keeps their files with them.
  await freeAttachmentFiles(attachmentFiles, db);

  return { deleted, requested };
}
