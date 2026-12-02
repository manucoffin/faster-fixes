import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { getStorageObject } from "@/server/storage/objects";
import { prisma } from "@workspace/db";

/**
 * The joined audio file of a Feedback's narrated Recording and its stored
 * content type, for a Member of its Organization. Membership is checked
 * before the file, so a non-Member learns nothing about the Feedback.
 */
export async function getJoinedAudioFile(
  { feedbackId, userId }: { feedbackId: string; userId: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      joinedAudio: { select: { key: true } },
      joinedAudioContentType: true,
      project: { select: { organizationId: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  // No joined file until the background job has run, nor when the join failed.
  const bytes =
    feedback.joinedAudio && feedback.joinedAudioContentType
      ? await getStorageObject(feedback.joinedAudio)
      : null;
  if (!bytes || !feedback.joinedAudioContentType) {
    throw new NotFoundError("Audio not found.");
  }

  return { bytes, contentType: feedback.joinedAudioContentType };
}

export type GetJoinedAudioFileOutput = Awaited<
  ReturnType<typeof getJoinedAudioFile>
>;
