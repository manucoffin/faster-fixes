import { prisma } from "@workspace/db";

import { isFeedbackLinkSecretValid } from "../_helpers/feedback-link";
import { buildReviewerEmailCard } from "../_helpers/reviewer-email-card";
import { parentAttachmentsSelect, toAttachmentLinks } from "./_attachment-read";
import {
  REVIEWER_ATTACHMENT_URL_EXPIRES_IN,
  reviewerRepliesQuery,
  toReviewerRepliesWithAttachments,
} from "./_reviewer-reply";

/**
 * The Feedback a Feedback link opens, shaped for its Reviewer, or null when
 * the link is dead: no such Feedback, a Video or imported one, an inactive
 * Reviewer or a secret that does not match. The caller never learns which.
 * The Feedback and each Reply carry their `ready` Attachments, signed as a
 * download. It carries the link's Reviewer's "Replies by email" card.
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
      projectId: true,
      videoId: true,
      origin: true,
      status: true,
      description: true,
      pageUrl: true,
      screenshot: { select: { key: true } },
      attachments: parentAttachmentsSelect,
      reviewer: {
        select: {
          id: true,
          isActive: true,
          linkGeneration: true,
          email: true,
          pendingEmail: true,
          emailConfirmedAt: true,
          stoppedEmailFingerprints: true,
        },
      },
      project: {
        select: {
          domain: true,
          notifyReviewerOnReply: true,
          notifyReviewerOnResolved: true,
          organization: { select: { name: true } },
        },
      },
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
    projectId: feedback.projectId,
    organizationName: feedback.project.organization.name,
    projectDomain: feedback.project.domain,
    emailCard: buildReviewerEmailCard(feedback),
    status: feedback.status,
    description: feedback.description,
    pageUrl: feedback.pageUrl,
    screenshot: feedback.screenshot,
    attachments: await toAttachmentLinks(
      feedback.attachments,
      REVIEWER_ATTACHMENT_URL_EXPIRES_IN,
    ),
    replies: await toReviewerRepliesWithAttachments(
      feedback.comments,
      feedback.project.organization.name,
    ),
  };
}

export type FindLinkedFeedbackOutput = Awaited<
  ReturnType<typeof findLinkedFeedback>
>;
