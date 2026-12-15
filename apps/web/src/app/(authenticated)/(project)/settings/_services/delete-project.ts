import {
  attachmentsUnderFeedback,
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/app/_domains/feedback/_services/_attachment-files";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { deleteAssets } from "@/server/storage/delete-assets";
import { prisma } from "@workspace/db";
import type { DeleteProjectInput } from "./delete-project.schema";

export async function deleteProject(
  { projectId, userId }: DeleteProjectInput & { userId: string },
  db: typeof prisma = prisma,
  deleteSnapshots: typeof deleteWebhookEventSnapshots = deleteWebhookEventSnapshots,
) {
  const project = await db.project.findUnique({ where: { id: projectId } });

  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  // Membership in the Project's Organization needs the loaded Project, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: {
      organizationId: project.organizationId,
      userId,
      role: { in: ["owner", "admin"] },
    },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  // The cascades only null each Asset reference or drop the audio segment rows,
  // so the screenshots, the Recordings with their audio segments and joined
  // audio, and the Videos' file and Poster Assets are collected first and
  // freed once the Project is gone.
  const feedbackAssets = await db.feedback.findMany({
    where: {
      projectId,
      OR: [
        { screenshotId: { not: null } },
        { recordingId: { not: null } },
        { audioSegments: { some: {} } },
        { joinedAudioId: { not: null } },
      ],
    },
    select: {
      screenshotId: true,
      recordingId: true,
      audioSegments: { select: { assetId: true } },
      joinedAudioId: true,
    },
  });
  const videos = await db.video.findMany({
    where: { projectId },
    select: { fileAssetId: true, posterAssetId: true },
  });

  const attachmentFiles = await findAttachmentFiles(
    db,
    attachmentsUnderFeedback({ projectId }),
  );

  await db.$transaction(async (tx) => {
    await deleteSnapshots({ projectId }, { db: tx });
    await tx.project.delete({ where: { id: projectId } });
  });

  await deleteAssets(
    [
      ...feedbackAssets.flatMap(
        ({ screenshotId, recordingId, audioSegments, joinedAudioId }) => [
          screenshotId,
          recordingId,
          ...audioSegments.map((segment) => segment.assetId),
          joinedAudioId,
        ],
      ),
      ...videos.flatMap(({ fileAssetId, posterAssetId }) => [
        fileAssetId,
        posterAssetId,
      ]),
    ].filter((id): id is string => id !== null),
  );

  await freeAttachmentFiles(attachmentFiles, db);

  return { id: projectId };
}
