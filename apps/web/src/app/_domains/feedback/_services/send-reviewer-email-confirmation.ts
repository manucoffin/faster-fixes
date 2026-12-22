import { withEmailConfirmation } from "@/app/_domains/project";
import { buildReviewerShareLinkPageUrl } from "@/app/_domains/video";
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
 * link to the page it was asked from: the Feedback page of `feedbackId`, or,
 * with no Feedback, the Share link page of the Reviewer's Video. Reads the
 * address now, so an address cancelled or confirmed since the request sends
 * nothing. An address another Widget Reviewer of the Project holds,
 * deactivated ones included, sends nothing either: the request answered as
 * for any address, so the page never reveals that it exists. Reviewers of a
 * Video may share an address. It carries no Stop link and no
 * `List-Unsubscribe` header, and is outside the Email ceiling: it counts no
 * unit and leaves when the ceiling is reached.
 */
export async function sendReviewerEmailConfirmation(
  { reviewerId, feedbackId }: { reviewerId: string; feedbackId: string | null },
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  if (feedbackId === null) {
    return sendVideoReviewerEmailConfirmation(reviewerId, db, mail);
  }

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

  await deliverConfirmationEmail(mail, {
    to: reviewer.pendingEmail,
    organizationName: feedback.project.organization.name,
    about: {
      kind: "website",
      projectName: feedback.project.name,
      projectDomain: feedback.project.domain,
    },
    confirmationLink,
  });

  return { sent: true } as const;
}

// The Share link page has no Feedback of its own: the link designates the
// Reviewer on the Video's current Share link.
async function sendVideoReviewerEmailConfirmation(
  reviewerId: string,
  db: typeof prisma,
  mail: Mailer,
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: {
      id: true,
      isActive: true,
      pendingEmail: true,
      videoShareTokenHash: true,
      video: {
        select: {
          title: true,
          shareTokenEncrypted: true,
          shareTokenHash: true,
        },
      },
      project: { select: { organization: { select: { name: true } } } },
    },
  });

  if (!reviewer) return { sent: false, reason: "feedback_gone" } as const;
  if (!reviewer.isActive || reviewer.pendingEmail === null) {
    return { sent: false, reason: "nothing_awaiting" } as const;
  }
  if (!reviewer.video) {
    return { sent: false, reason: "no_feedback_page" } as const;
  }

  // A Share link revoked since the Reviewer came through it is not theirs to
  // receive. The address is erased by the 7-day rule.
  if (reviewer.videoShareTokenHash !== reviewer.video.shareTokenHash) {
    return { sent: false, reason: "share_link_unavailable" } as const;
  }

  const pageUrl = buildReviewerShareLinkPageUrl(
    reviewer.video.shareTokenEncrypted,
    reviewer.id,
  );
  if (pageUrl === null) {
    return { sent: false, reason: "share_link_unavailable" } as const;
  }

  await deliverConfirmationEmail(mail, {
    to: reviewer.pendingEmail,
    organizationName: reviewer.project.organization.name,
    about: { kind: "video", videoTitle: reviewer.video.title },
    confirmationLink: withEmailConfirmation(pageUrl, {
      reviewerId: reviewer.id,
      pendingEmail: reviewer.pendingEmail,
    }),
  });

  return { sent: true } as const;
}

async function deliverConfirmationEmail(
  mail: Mailer,
  {
    to,
    organizationName,
    about,
    confirmationLink,
  }: Pick<
    ReviewerEmailConfirmationEmailProps,
    "organizationName" | "about" | "confirmationLink"
  > & { to: string },
) {
  const { html, text } = await renderEmail(
    createElement<ReviewerEmailConfirmationEmailProps>(
      ReviewerEmailConfirmationEmail,
      {
        organizationName,
        about,
        confirmationLink,
        privacyNoticeUrl: getReviewerPrivacyNoticeUrl(),
      },
    ),
  );

  await mail.emails.send({
    from: formatReviewerSender(organizationName, NO_REPLY_EMAIL),
    to,
    subject: `Confirm your email address for replies from ${organizationName}`,
    body: html,
    text,
  });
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
