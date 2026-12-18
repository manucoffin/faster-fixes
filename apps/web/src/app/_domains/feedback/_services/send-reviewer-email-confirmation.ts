import { withEmailConfirmation } from "@/app/_domains/project";
import { mailer } from "@/lib/mailer/client";
import { NO_REPLY_EMAIL } from "@/lib/mailer/constants";
import { formatReviewerSender } from "@/lib/mailer/instance-name";
import { renderEmail } from "@/lib/mailer/render-email";
import { getReviewerPrivacyNoticeUrl } from "@/lib/mailer/reviewer-privacy-notice";
import {
  ReviewerEmailConfirmationEmail,
  type ReviewerEmailConfirmationEmailProps,
} from "@/lib/mailer/templates/reviewer-email-confirmation";
import type { Mailer } from "@/lib/mailer/types";
import { prisma } from "@workspace/db";
import { createElement } from "react";

import { buildFeedbackLinkUrl } from "../_helpers/feedback-link";

/**
 * Sends the confirmation email of the address a Reviewer is awaiting, with a
 * link to the Feedback page it was asked from. Reads the address now, so an
 * address cancelled or confirmed since the request sends nothing. An address
 * another Widget Reviewer of the Project holds, deactivated ones included,
 * sends nothing either: the request answered as for any address, so the page
 * never reveals that it exists. It carries
 * no Stop link and no `List-Unsubscribe` header, and is outside the Email
 * ceiling: it counts no unit and leaves when the ceiling is reached.
 */
export async function sendReviewerEmailConfirmation(
  { reviewerId, feedbackId }: { reviewerId: string; feedbackId: string },
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      id: true,
      projectId: true,
      videoId: true,
      origin: true,
      reviewer: {
        select: {
          id: true,
          isActive: true,
          linkGeneration: true,
          pendingEmail: true,
        },
      },
      project: {
        select: {
          name: true,
          domain: true,
          organization: { select: { name: true } },
        },
      },
    },
  });

  const reviewer = feedback?.reviewer;
  if (!feedback || !reviewer || reviewer.id !== reviewerId) {
    return { sent: false, reason: "feedback_gone" } as const;
  }
  if (!reviewer.isActive || reviewer.pendingEmail === null) {
    return { sent: false, reason: "nothing_awaiting" } as const;
  }
  // Only a page Feedback has a Feedback page to come back to.
  if (feedback.videoId !== null || feedback.origin === "import") {
    return { sent: false, reason: "no_feedback_page" } as const;
  }

  if (
    await isEmailHeldByAnotherWidgetReviewer(db, {
      projectId: feedback.projectId,
      reviewerId: reviewer.id,
      email: reviewer.pendingEmail,
    })
  ) {
    return { sent: false, reason: "address_taken" } as const;
  }

  const confirmationLink = withEmailConfirmation(
    buildFeedbackLinkUrl({
      feedbackId: feedback.id,
      reviewerId: reviewer.id,
      linkGeneration: reviewer.linkGeneration,
    }),
    { reviewerId: reviewer.id, pendingEmail: reviewer.pendingEmail },
  );

  const organizationName = feedback.project.organization.name;
  const { html, text } = await renderEmail(
    createElement<ReviewerEmailConfirmationEmailProps>(
      ReviewerEmailConfirmationEmail,
      {
        organizationName,
        projectName: feedback.project.name,
        projectDomain: feedback.project.domain,
        confirmationLink,
        privacyNoticeUrl: getReviewerPrivacyNoticeUrl(),
      },
    ),
  );

  await mail.emails.send({
    from: formatReviewerSender(organizationName, NO_REPLY_EMAIL),
    to: reviewer.pendingEmail,
    subject: `Confirm your email address for replies from ${organizationName}`,
    body: html,
    text,
  });

  return { sent: true } as const;
}

async function isEmailHeldByAnotherWidgetReviewer(
  db: typeof prisma,
  {
    projectId,
    reviewerId,
    email,
  }: { projectId: string; reviewerId: string; email: string },
) {
  const holder = await db.reviewer.findFirst({
    where: { projectId, videoId: null, email, id: { not: reviewerId } },
    select: { id: true },
  });
  return holder !== null;
}

export type SendReviewerEmailConfirmationOutput = Awaited<
  ReturnType<typeof sendReviewerEmailConfirmation>
>;
