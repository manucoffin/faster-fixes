import { mailer } from "@/lib/mailer/client";
import { NO_REPLY_EMAIL } from "@/lib/mailer/constants";
import { formatReviewerSender } from "@/lib/mailer/instance-name";
import { renderEmail } from "@/lib/mailer/render-email";
import { getReviewerPrivacyNoticeUrl } from "@/lib/mailer/reviewer-privacy-notice";
import {
  ReviewerInviteEmail,
  type ReviewerInviteEmailProps,
} from "@/lib/mailer/templates/reviewer-invite";
import type { Mailer } from "@/lib/mailer/types";
import { prisma } from "@workspace/db";
import { createElement } from "react";

import { buildReviewerLink } from "../_helpers/reviewer-link";
import { buildStopLink, canEmailReviewer } from "../_helpers/stop-link";

/**
 * Hands a requested Invite email to the mailer. The request already counted
 * it; this reads the Reviewer again, so a stop, a revocation or a removed
 * address since then sends nothing. The link is rebuilt here, on the
 * Project's domain, so the token never travels in the event.
 */
export async function sendReviewerInviteEmail(
  {
    reviewerId,
    invitedByUserId,
  }: { reviewerId: string; invitedByUserId?: string },
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: {
      id: true,
      videoId: true,
      isActive: true,
      email: true,
      stoppedEmailFingerprints: true,
      tokenEncrypted: true,
      project: {
        select: {
          name: true,
          domain: true,
          organization: { select: { name: true } },
        },
      },
    },
  });

  if (!reviewer || reviewer.videoId !== null || !reviewer.email) {
    return { sent: false, reason: "no_recipient" } as const;
  }
  if (!canEmailReviewer(reviewer)) {
    return { sent: false, reason: "reviewer_unreachable" } as const;
  }

  const reviewerLink = buildReviewerLink({
    domain: reviewer.project.domain,
    tokenEncrypted: reviewer.tokenEncrypted,
  });
  if (!reviewerLink) {
    return { sent: false, reason: "link_unavailable" } as const;
  }

  const inviter = invitedByUserId
    ? await db.user.findUnique({
        where: { id: invitedByUserId },
        select: { name: true, email: true },
      })
    : null;

  const organizationName = reviewer.project.organization.name;
  const stopLink = buildStopLink(reviewer.id);
  const { html, text } = await renderEmail(
    createElement<ReviewerInviteEmailProps>(ReviewerInviteEmail, {
      organizationName,
      inviterName: inviter?.name.trim(),
      projectName: reviewer.project.name,
      repliesRead: inviter !== null,
      projectDomain: reviewer.project.domain,
      reviewerLink,
      stopLink: stopLink.url,
      privacyNoticeUrl: getReviewerPrivacyNoticeUrl(),
    }),
  );

  await mail.emails.send({
    from: formatReviewerSender(organizationName, NO_REPLY_EMAIL),
    to: reviewer.email,
    subject: `${organizationName} invites you to review ${reviewer.project.name}`,
    body: html,
    text,
    headers: stopLink.headers,
    ...(inviter ? { replyTo: inviter.email } : {}),
  });

  return { sent: true } as const;
}

export type SendReviewerInviteEmailOutput = Awaited<
  ReturnType<typeof sendReviewerInviteEmail>
>;
