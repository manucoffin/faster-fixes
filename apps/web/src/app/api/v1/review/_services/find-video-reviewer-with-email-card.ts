import { buildReviewerEmailCard } from "@/app/_domains/feedback/_helpers/reviewer-email-card";
import { prisma } from "@workspace/db";
import { hashReviewerSecret } from "../_helpers/hash-reviewer-secret";

/**
 * The Reviewer the browser-held secret belongs to, as the Share link page's
 * read shows them to their own browser: their name and their "Replies by
 * email" card. Null like `findVideoReviewer`. Never read for another
 * Reviewer, whose address the page never carries.
 */
export async function findVideoReviewerWithEmailCard(
  secret: string | null,
  videoId: string,
) {
  if (!secret) return null;

  const reviewer = await prisma.reviewer.findFirst({
    where: { videoId, token: hashReviewerSecret(secret), isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      pendingEmail: true,
      emailConfirmedAt: true,
      stoppedEmailFingerprints: true,
      project: {
        select: { notifyReviewerOnReply: true, notifyReviewerOnResolved: true },
      },
    },
  });
  if (!reviewer) return null;

  return {
    id: reviewer.id,
    name: reviewer.name,
    emailCard: buildReviewerEmailCard({ reviewer, project: reviewer.project }),
  };
}

export type FindVideoReviewerWithEmailCardOutput = Awaited<
  ReturnType<typeof findVideoReviewerWithEmailCard>
>;
