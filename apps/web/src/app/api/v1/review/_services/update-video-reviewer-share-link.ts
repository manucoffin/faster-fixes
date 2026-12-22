import { prisma } from "@workspace/db";

/**
 * Records that this Reviewer of a Video came through the Share link with this
 * hash. Emails to the Reviewer wait until it is the Video's current one, so a
 * revoked link's Reviewer is never handed its replacement.
 */
export async function updateVideoReviewerShareLink({
  reviewerId,
  shareTokenHash,
}: {
  reviewerId: string;
  shareTokenHash: string;
}) {
  // Most reads find the hash already current: only a change writes.
  return prisma.reviewer.updateMany({
    where: { id: reviewerId, videoShareTokenHash: { not: shareTokenHash } },
    data: { videoShareTokenHash: shareTokenHash },
  });
}

export type UpdateVideoReviewerShareLinkOutput = Awaited<
  ReturnType<typeof updateVideoReviewerShareLink>
>;
