import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { reviewerReadSelect, toReviewerRead } from "./_reviewer-read";

type GetReviewerInput = {
  reviewerId: string;
  /** The Projects the caller may read: the read's whole scope. */
  projectIds: string[];
};

/** One Reviewer of the given Projects, whatever brought them. */
export async function getReviewer(
  { reviewerId, projectIds }: GetReviewerInput,
  db: typeof prisma = prisma,
) {
  const reviewer = await db.reviewer.findFirst({
    where: { id: reviewerId, projectId: { in: projectIds } },
    select: reviewerReadSelect,
  });

  if (!reviewer) throw new NotFoundError("Reviewer not found.");

  return toReviewerRead(reviewer);
}

export type GetReviewerOutput = Awaited<ReturnType<typeof getReviewer>>;
