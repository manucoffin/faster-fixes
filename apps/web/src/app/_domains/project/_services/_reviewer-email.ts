import type { prisma } from "@workspace/db";

import { ReviewerEmailTakenError } from "../_helpers/reviewer-email-taken-error";

/** Trimmed and lower-cased; an empty or missing address is no address. */
export function normalizeReviewerEmail(email: string | null | undefined) {
  const normalized = email?.trim().toLowerCase() ?? "";
  return normalized === "" ? null : normalized;
}

/**
 * Refuses an address another Widget Reviewer of the Project holds, deactivated
 * ones included. The database index holds the same rule.
 */
export async function requireFreeReviewerEmail(
  db: typeof prisma,
  {
    projectId,
    email,
    reviewerId,
  }: { projectId: string; email: string; reviewerId?: string },
) {
  const holder = await db.reviewer.findFirst({
    where: {
      projectId,
      email,
      videoId: null,
      ...(reviewerId ? { id: { not: reviewerId } } : {}),
    },
    select: { id: true, name: true, isActive: true },
  });

  if (holder) {
    throw new ReviewerEmailTakenError(holder);
  }
}
