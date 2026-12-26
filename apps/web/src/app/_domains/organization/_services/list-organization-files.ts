import { findAttachmentFiles } from "@/server/storage/attachment-files";
import { isStorageKeyUnder } from "@/server/storage/storage-key";
import { prisma } from "@workspace/db";

/**
 * The stored files an Organization's deletion would leave behind. The
 * database cascades its Projects, Feedback, Videos and Attachments but keeps
 * their Assets and stored files, so they are read before the deletion and
 * freed with `deleteOrganizationFiles` once it went through.
 */
export async function listOrganizationFiles(
  { organizationId }: { organizationId: string },
  db: typeof prisma = prisma,
) {
  const project = { organizationId };

  const feedbackAssets = await db.feedback.findMany({
    where: {
      project,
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
    where: { project },
    select: { fileAssetId: true, posterAssetId: true },
  });

  // By Organization, not by Feedback: an upload not attached yet goes with
  // the Organization too.
  const attachmentFiles = await findAttachmentFiles(db, { organizationId });

  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: { logo: true },
  });
  const logo = organization?.logo ?? null;

  return {
    assetIds: [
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
    attachmentFiles,
    // An owner or admin can write any string to `logo` through Better Auth, so
    // only an object of this Organization's logo folder is freed.
    logoKey:
      logo !== null &&
      isStorageKeyUnder(logo, `organization-logos/${organizationId}/`)
        ? logo
        : null,
  };
}

export type ListOrganizationFilesOutput = Awaited<
  ReturnType<typeof listOrganizationFiles>
>;
