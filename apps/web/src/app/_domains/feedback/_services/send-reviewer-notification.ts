import { buildStopLink, canEmailReviewer } from "@/app/_domains/project";
import { buildShareLinkPageUrlOf } from "@/app/_domains/video";
import { mailer } from "@/lib/mailer/client";
import { NO_REPLY_EMAIL } from "@/lib/mailer/constants";
import { formatReviewerSender } from "@/lib/mailer/instance-name";
import { renderEmail } from "@/lib/mailer/render-email";
import { getReviewerPrivacyNoticeUrl } from "@/lib/mailer/reviewer-privacy-notice";
import {
  ReviewerNotificationEmail,
  type ReviewerNotificationEmailProps,
} from "@/lib/mailer/templates/reviewer-notification";
import {
  ReviewerResolutionNotificationEmail,
  type ReviewerResolutionNotificationEmailProps,
} from "@/lib/mailer/templates/reviewer-resolution-notification";
import type { Mailer } from "@/lib/mailer/types";
import {
  announceEmailCeilingReached,
  getEmailCeiling,
} from "@/server/auth/subscription";
import { recordEmailCeilingUnit } from "@/server/auth/subscription/record-email-ceiling-unit";
import { prisma } from "@workspace/db";
import { createElement } from "react";
import Markdown from "react-markdown";

import { commentMarkdownOptions } from "../_helpers/comment-markdown-options";
import { buildFeedbackLinkUrl } from "../_helpers/feedback-link";
import { toFeedbackReminder } from "../_helpers/feedback-reminder";
import { FEEDBACK_TITLE_TRANSCRIPT_SELECT } from "../_helpers/get-feedback-title";
import { parentAttachmentNamesSelect } from "./_attachment-read";
import { reviewerReplySelect, toReviewerReplies } from "./_reviewer-reply";

export type SendReviewerNotificationDeps = {
  db?: typeof prisma;
  mail?: Mailer;
  now?: () => Date;
  readEmailCeiling?: (organizationId: string) => Promise<{ allowed: boolean }>;
  recordUnit?: (organizationId: string) => Promise<void>;
  announceCeilingReached?: (organizationId: string) => Promise<void>;
};

/** Why a closed window sent nothing. Its marks are cleared all the same. */
export type ReviewerNotificationDropReason =
  | "reviewer_unreachable"
  | "feedback_imported"
  | "share_link_unavailable"
  | "replies_off"
  | "resolutions_off"
  | "email_ceiling_reached";

const REMINDER_SELECT = {
  id: true,
  description: true,
  recordingDurationMs: true,
  transcript: { select: FEEDBACK_TITLE_TRANSCRIPT_SELECT },
} as const;

/**
 * Runs when the window of a Feedback's Reviewer notification closes. Claims
 * the pending Replies as they are now, so an edited Reply goes out in its last
 * state and a deleted one is gone, and the resolution notice if the Feedback
 * is still `resolved`, then judges every condition once: when one fails
 * nothing is sent and the claimed marks stay cleared, so nothing goes out
 * later either. Replies go out in one email for the Feedback, with its
 * resolution when claimed too. A resolution with no Reply also takes the
 * Reviewer's other pending resolutions that have no pending Reply, and one
 * email lists them all. Each email counts one unit of the Email ceiling. A
 * Feedback about a Video is judged the same way and opens the Share link page
 * on it; when that link can no longer be rebuilt nothing is sent.
 */
export async function sendReviewerNotification(
  { feedbackId }: { feedbackId: string },
  {
    db = prisma,
    mail = mailer,
    now = () => new Date(),
    readEmailCeiling = (organizationId) => getEmailCeiling(organizationId, db),
    recordUnit = (organizationId) =>
      recordEmailCeilingUnit(organizationId, "reviewer_notification", db),
    announceCeilingReached = announceEmailCeilingReached,
  }: SendReviewerNotificationDeps = {},
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      ...REMINDER_SELECT,
      origin: true,
      videoId: true,
      video: {
        select: {
          title: true,
          shareTokenEncrypted: true,
          shareTokenHash: true,
        },
      },
      reviewer: {
        select: {
          id: true,
          isActive: true,
          videoShareTokenHash: true,
          email: true,
          emailConfirmedAt: true,
          stoppedEmailFingerprints: true,
          linkGeneration: true,
        },
      },
      project: {
        select: {
          name: true,
          notifyReviewerOnReply: true,
          notifyReviewerOnResolved: true,
          organizationId: true,
          organization: { select: { name: true } },
        },
      },
    },
  });
  // Deleting a Feedback deletes its Comments, marks included.
  if (!feedback) return { sent: false, reason: "feedback_gone" } as const;

  // Atomic: of two windows closing together, one claims each mark.
  const claimedReplyIds = (
    await db.comment.updateManyAndReturn({
      where: { feedbackId, notificationPending: true },
      data: { notificationPending: false },
      select: { id: true },
    })
  ).map((comment) => comment.id);
  const [claimedResolution] = await db.feedback.updateManyAndReturn({
    where: { id: feedbackId, resolutionNoticePending: true },
    data: { resolutionNoticePending: false },
    select: { status: true },
  });
  // Leaving `resolved` clears the mark, so this only guards a race with it.
  const resolutionClaimed = claimedResolution?.status === "resolved";
  if (claimedReplyIds.length === 0 && !resolutionClaimed) {
    return { sent: false, reason: "nothing_pending" } as const;
  }

  const { reviewer, project, video } = feedback;
  const linkOf = buildLinkOf(feedback);
  const includeReplies =
    claimedReplyIds.length > 0 && project.notifyReviewerOnReply;
  const includeResolution =
    resolutionClaimed && project.notifyReviewerOnResolved;
  const dropReason = await readDropReason(
    { ...feedback, linkable: linkOf !== null },
    {
      includeReplies,
      includeResolution,
      claimedReplies: claimedReplyIds.length > 0,
    },
    readEmailCeiling,
  );
  if (dropReason === "email_ceiling_reached") {
    await announceCeilingReached(project.organizationId);
  }
  if (dropReason || !linkOf) {
    return {
      sent: false,
      reason: dropReason ?? "share_link_unavailable",
    } as const;
  }

  // Read after the claim, so a Reply edited up to now goes out in its last
  // state and a Reply deleted up to now is not read.
  const rows = includeReplies
    ? await db.comment.findMany({
        where: { id: { in: claimedReplyIds }, visibility: "reviewer" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          ...reviewerReplySelect,
          attachments: parentAttachmentNamesSelect,
        },
      })
    : [];
  const replies = toReviewerReplies(rows, project.organization.name);
  const attachmentNamesOf = new Map(
    rows.map((row) => [
      row.id,
      row.attachments.map((attachment) => attachment.filename),
    ]),
  );
  if (replies.length === 0 && !includeResolution) {
    return { sent: false, reason: "nothing_pending" } as const;
  }

  const resolvedIds = includeResolution ? [feedbackId] : [];
  const stopLink = buildStopLink(reviewer.id);
  // A Reviewer of a Video has all their Feedback on that Video.
  const reviewedName = video?.title ?? project.name;
  const common = {
    organizationName: project.organization.name,
    reviewedName,
    addressSetByReviewer: reviewer.emailConfirmedAt !== null,
    stopLink: stopLink.url,
    privacyNoticeUrl: getReviewerPrivacyNoticeUrl(),
  };

  let email: { subject: string; html: string; text: string };
  if (replies.length > 0) {
    const { html, text } = await renderEmail(
      createElement<ReviewerNotificationEmailProps>(ReviewerNotificationEmail, {
        ...common,
        feedbackReminder: toFeedbackReminder(feedback),
        replies: replies.map((reply) => ({
          id: reply.id,
          authorName: reply.author.name,
          body: reply.body
            ? createElement(Markdown, commentMarkdownOptions, reply.body)
            : null,
          attachmentNames: attachmentNamesOf.get(reply.id) ?? [],
        })),
        resolved: includeResolution,
        feedbackLink: linkOf(feedbackId),
      }),
    );
    const verb = includeResolution ? "replied to and resolved" : "replied to";
    email = {
      subject: `${project.organization.name} ${verb} your feedback on ${reviewedName}`,
      html,
      text,
    };
  } else {
    // The windows of these other Feedback then close on nothing.
    const others = await claimOtherResolutions(db, {
      reviewerId: reviewer.id,
      feedbackId,
    });
    resolvedIds.push(...others.map((other) => other.id));
    const items = [feedback, ...others].map((item) => ({
      id: item.id,
      reminder: toFeedbackReminder(item),
      feedbackLink: linkOf(item.id),
    }));
    const { html, text } = await renderEmail(
      createElement<ReviewerResolutionNotificationEmailProps>(
        ReviewerResolutionNotificationEmail,
        { ...common, feedback: items },
      ),
    );
    const what =
      items.length === 1 ? "your feedback" : `${items.length} of your feedback`;
    email = {
      subject: `${project.organization.name} resolved ${what} on ${reviewedName}`,
      html,
      text,
    };
  }

  const sentReplyIds = replies.map((reply) => reply.id);
  try {
    await mail.emails.send({
      from: formatReviewerSender(project.organization.name, NO_REPLY_EMAIL),
      // Checked by `readDropReason`: an unreachable Reviewer has no address.
      to: reviewer.email ?? "",
      subject: email.subject,
      body: email.html,
      text: email.text,
      headers: stopLink.headers,
    });
  } catch (error) {
    // Nothing left: give the marks back so the function's retry claims them.
    await db.comment.updateMany({
      where: { id: { in: sentReplyIds } },
      data: { notificationPending: true },
    });
    await db.feedback.updateMany({
      where: { id: { in: resolvedIds }, status: "resolved" },
      data: { resolutionNoticePending: true },
    });
    throw error;
  }

  const notifiedAt = now();
  await db.comment.updateMany({
    where: { id: { in: sentReplyIds }, notifiedAt: null },
    data: { notifiedAt },
  });
  await recordUnit(project.organizationId);

  return {
    sent: true,
    replyCount: sentReplyIds.length,
    resolvedCount: resolvedIds.length,
  } as const;
}

/**
 * Claims the resolution notices pending on the Reviewer's other `resolved`
 * Feedback that have no pending Reply: a Feedback with one keeps its own
 * email.
 */
async function claimOtherResolutions(
  db: typeof prisma,
  { reviewerId, feedbackId }: { reviewerId: string; feedbackId: string },
) {
  const claimed = await db.feedback.updateManyAndReturn({
    where: {
      reviewerId,
      id: { not: feedbackId },
      status: "resolved",
      resolutionNoticePending: true,
      comments: { none: { notificationPending: true } },
    },
    data: { resolutionNoticePending: false },
    select: { id: true },
  });
  if (claimed.length === 0) return [];

  return db.feedback.findMany({
    where: { id: { in: claimed.map((row) => row.id) } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: REMINDER_SELECT,
  });
}

/**
 * Where each Feedback of the email opens: its Feedback page, or for a
 * Feedback about a Video the Share link page opened on it, which never makes
 * the opener that Reviewer. `null` when the Video's Share link can no longer
 * be rebuilt, or was revoked since the Reviewer last came through it: the
 * email would point at a dead page or hand them a link they were not given.
 */
function buildLinkOf(feedback: {
  videoId: string | null;
  video: { shareTokenEncrypted: string; shareTokenHash: string } | null;
  reviewer: {
    id: string;
    linkGeneration: string;
    videoShareTokenHash: string | null;
  };
}): ((feedbackId: string) => string) | null {
  const { video, reviewer } = feedback;
  if (feedback.videoId === null) {
    return (feedbackId) =>
      buildFeedbackLinkUrl({
        feedbackId,
        reviewerId: reviewer.id,
        linkGeneration: reviewer.linkGeneration,
      });
  }
  if (!video || reviewer.videoShareTokenHash !== video.shareTokenHash) {
    return null;
  }
  return buildShareLinkPageUrlOf(video.shareTokenEncrypted);
}

async function readDropReason(
  feedback: {
    origin: string;
    linkable: boolean;
    reviewer: Parameters<typeof canEmailReviewer>[0];
    project: { organizationId: string };
  },
  kinds: {
    includeReplies: boolean;
    includeResolution: boolean;
    claimedReplies: boolean;
  },
  readEmailCeiling: (organizationId: string) => Promise<{ allowed: boolean }>,
): Promise<ReviewerNotificationDropReason | null> {
  if (!canEmailReviewer(feedback.reviewer)) return "reviewer_unreachable";
  if (feedback.origin === "import") return "feedback_imported";
  if (!feedback.linkable) return "share_link_unavailable";
  // Each kind follows its own Project switch; nothing left means nothing sent.
  if (!kinds.includeReplies && !kinds.includeResolution) {
    return kinds.claimedReplies ? "replies_off" : "resolutions_off";
  }
  const ceiling = await readEmailCeiling(feedback.project.organizationId);
  if (!ceiling.allowed) return "email_ceiling_reached";
  return null;
}

export type SendReviewerNotificationOutput = Awaited<
  ReturnType<typeof sendReviewerNotification>
>;
