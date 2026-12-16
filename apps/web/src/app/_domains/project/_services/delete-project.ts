import { deleteAssets } from "@/server/storage/delete-assets";
import {
  attachmentsUnderFeedback,
  findAttachmentFiles,
  freeAttachmentFiles,
} from "@/server/storage/attachment-files";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { authorizeProjectEditor, type ProjectEditor } from "./_project-editor";

/**
 * Clears the snapshots of the Webhook events about the Project and fails
 * their Deliveries under way, in the deletion's transaction. The Webhooks
 * domain owns it, so the caller passes it in.
 */
type DeleteProjectWebhookSnapshots = (
  about: { projectId: string },
  options: { db: Prisma.TransactionClient },
) => Promise<void>;

/**
 * Deletes a Project with everything it holds: Feedback, Comments, Videos,
 * Reviewers and their files. No Webhook event is published for what goes
 * with it. The Project leaves the chosen list of every API token and Webhook
 * endpoint through the database, and an emptied list never widens to every
 * Project.
 */
export async function deleteProject(
  { projectId, ...editor }: { projectId: string } & ProjectEditor,
  {
    deleteWebhookSnapshots,
    db = prisma,
  }: {
    deleteWebhookSnapshots: DeleteProjectWebhookSnapshots;
    db?: typeof prisma;
  },
) {
  await authorizeProjectEditor(
    db,
    projectId,
    editor,
    "Only owners and admins can delete a Project.",
  );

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
    await deleteWebhookSnapshots({ projectId }, { db: tx });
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

export type DeleteProjectOutput = Awaited<ReturnType<typeof deleteProject>>;
