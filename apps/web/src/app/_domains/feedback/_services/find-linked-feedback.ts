import { prisma } from "@workspace/db";

import { isFeedbackLinkSecretValid } from "../_helpers/feedback-link";
import { reviewerRepliesQuery, toReviewerReplies } from "./_reviewer-reply";

/**
 * The Feedback a Feedback link opens, shaped for its Reviewer, or null when
 * the link is dead: no such Feedback, a Video or imported one, an inactive
 * Reviewer or a secret that does not match. The caller never learns which.
 */
export async function findLinkedFeedback(
  { feedbackId, secret }: { feedbackId: string; secret: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    // Only what the Feedback page shows, plus what decides the link is live.
    select: {
      id: true,
      videoId: true,
      origin: true,
      status: true,
      description: true,
      pageUrl: true,
      screenshot: { select: { key: true } },
      reviewer: {
        select: { id: true, isActive: true, linkGeneration: true },
      },
      project: { select: { organization: { select: { name: true } } } },
      comments: reviewerRepliesQuery,
    },
  });

  if (
    !feedback ||
    feedback.videoId !== null ||
    feedback.origin === "import" ||
    !feedback.reviewer.isActive ||
    !isFeedbackLinkSecretValid(secret, {
      feedbackId: feedback.id,
      reviewerId: feedback.reviewer.id,
      linkGeneration: feedback.reviewer.linkGeneration,
    })
  ) {
    return null;
  }

  return {
    id: feedback.id,
    reviewerId: feedback.reviewer.id,
    organizationName: feedback.project.organization.name,
    status: feedback.status,
    description: feedback.description,
    pageUrl: feedback.pageUrl,
    screenshot: feedback.screenshot,
    replies: toReviewerReplies(
      feedback.comments,
      feedback.project.organization.name,
    ),
  };
}

export type FindLinkedFeedbackOutput = Awaited<
  ReturnType<typeof findLinkedFeedback>
>;
