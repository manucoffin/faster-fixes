import { prisma } from "@workspace/db";

/**
 * The active Reviewer of this Video a confirmation link designates by id, or
 * null. A confirmation needs the Share link and its own secret only, not the
 * browser-held Reviewer secret, so it works on another device.
 */
export async function findDesignatedVideoReviewer(
  reviewerId: string | null,
  videoId: string,
) {
  if (!reviewerId) return null;

  return prisma.reviewer.findFirst({
    where: { id: reviewerId, videoId, isActive: true },
    select: { id: true },
  });
}

export type FindDesignatedVideoReviewerOutput = Awaited<
  ReturnType<typeof findDesignatedVideoReviewer>
>;
