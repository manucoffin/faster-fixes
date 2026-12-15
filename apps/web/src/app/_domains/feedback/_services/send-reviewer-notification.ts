import { buildStopLink, canEmailReviewer } from "@/app/_domains/project";
import { mailer } from "@/lib/mailer/client";
import { NO_REPLY_EMAIL } from "@/lib/mailer/constants";
import { formatReviewerSender } from "@/lib/mailer/instance-name";
import { renderEmail } from "@/lib/mailer/render-email";
import { getReviewerPrivacyNoticeUrl } from "@/lib/mailer/reviewer-privacy-notice";
import {
  ReviewerNotificationEmail,
  type ReviewerNotificationEmailProps,
} from "@/lib/mailer/templates/reviewer-notification";
import type { Mailer } from "@/lib/mailer/types";
import { getEmailCeiling } from "@/server/auth/subscription";
import { recordEmailCeilingUnit } from "@/server/auth/subscription/record-email-ceiling-unit";
import { prisma } from "@workspace/db";
import { createElement } from "react";
import Markdown from "react-markdown";

import { commentMarkdownOptions } from "../_helpers/comment-markdown-options";
import { buildFeedbackLinkUrl } from "../_helpers/feedback-link";
import {
  FEEDBACK_TITLE_TRANSCRIPT_SELECT,
  getFeedbackTitle,
  readTitleFirstSentence,
} from "../_helpers/get-feedback-title";
import { reviewerReplySelect, toReviewerReplies } from "./_reviewer-reply";

const REMINDER_MAX_LENGTH = 200;

export type SendReviewerNotificationDeps = {
  db?: typeof prisma;
  mail?: Mailer;
  now?: () => Date;
  readEmailCeiling?: (organizationId: string) => Promise<{ allowed: boolean }>;
  recordUnit?: (organizationId: string) => Promise<void>;
};

/** Why a closed window sent nothing. Its marks are cleared all the same. */
export type ReviewerNotificationDropReason =
  | "reviewer_unreachable"
  | "feedback_imported"
  | "feedback_about_video"
  | "replies_off"
  | "email_ceiling_reached";

/**
 * Runs when the window of a Feedback's Reviewer notification closes. Claims
 * the pending Replies as they are now, so an edited Reply goes out in its last
 * state and a deleted one is gone, then judges every condition once: when one
 * fails nothing is sent and the claimed marks stay cleared, so nothing goes
 * out later either. Otherwise one email holds every claimed Reply, each of
 * them receives its notified time, and the email counts one unit of the
 * Email ceiling.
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
  }: SendReviewerNotificationDeps = {},
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      id: true,
      origin: true,
      videoId: true,
      description: true,
      recordingDurationMs: true,
      transcript: { select: FEEDBACK_TITLE_TRANSCRIPT_SELECT },
      reviewer: {
        select: {
          id: true,
          isActive: true,
          email: true,
          stoppedEmailFingerprints: true,
          linkGeneration: true,
        },
      },
      project: {
        select: {
          name: true,
          notifyReviewerOnReply: true,
          organizationId: true,
          organization: { select: { name: true } },
        },
      },
    },
  });
  // Deleting a Feedback deletes its Comments, marks included.
  if (!feedback) return { sent: false, reason: "feedback_gone" } as const;

  // Atomic: of two windows closing together, one claims each Reply.
  const claimed = await db.comment.updateManyAndReturn({
    where: { feedbackId, notificationPending: true },
    data: { notificationPending: false },
    select: { id: true },
  });
  if (claimed.length === 0) {
    return { sent: false, reason: "nothing_pending" } as const;
  }
  const claimedIds = claimed.map((comment) => comment.id);

  const { reviewer, project } = feedback;
  const dropReason = await readDropReason(feedback, readEmailCeiling);
  if (dropReason) return { sent: false, reason: dropReason } as const;

  // Read after the claim, so a Reply edited up to now goes out in its last
  // state and a Reply deleted up to now is not read.
  const rows = await db.comment.findMany({
    where: { id: { in: claimedIds }, visibility: "reviewer" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: reviewerReplySelect,
  });
  const replies = toReviewerReplies(rows, project.organization.name);
  if (replies.length === 0) {
    return { sent: false, reason: "nothing_pending" } as const;
  }

  // Checked by `readDropReason`: an unreachable Reviewer has no address.
  const to = reviewer.email ?? "";
  const stopLink = buildStopLink(reviewer.id);
  const { html, text } = await renderEmail(
    createElement<ReviewerNotificationEmailProps>(ReviewerNotificationEmail, {
      organizationName: project.organization.name,
      projectName: project.name,
      feedbackReminder: toReminder(
        getFeedbackTitle({
          description: feedback.description,
          recordingDurationMs: feedback.recordingDurationMs,
          firstSentence: readTitleFirstSentence(feedback.transcript),
        }),
      ),
      replies: replies.map((reply) => ({
        id: reply.id,
        authorName: reply.author.name,
        body: createElement(Markdown, commentMarkdownOptions, reply.body),
      })),
      feedbackLink: buildFeedbackLinkUrl({
        feedbackId,
        reviewerId: reviewer.id,
        linkGeneration: reviewer.linkGeneration,
      }),
      stopLink: stopLink.url,
      privacyNoticeUrl: getReviewerPrivacyNoticeUrl(),
    }),
  );

  const sentIds = replies.map((reply) => reply.id);
  try {
    await mail.emails.send({
      from: formatReviewerSender(project.organization.name, NO_REPLY_EMAIL),
      to,
      subject: `${project.organization.name} replied to your feedback on ${project.name}`,
      body: html,
      text,
      headers: stopLink.headers,
    });
  } catch (error) {
    // Nothing left: give the marks back so the function's retry claims them.
    await db.comment.updateMany({
      where: { id: { in: sentIds } },
      data: { notificationPending: true },
    });
    throw error;
  }

  const notifiedAt = now();
  await db.comment.updateMany({
    where: { id: { in: sentIds }, notifiedAt: null },
    data: { notifiedAt },
  });
  await recordUnit(project.organizationId);

  return { sent: true, replyCount: sentIds.length } as const;
}

async function readDropReason(
  feedback: {
    origin: string;
    videoId: string | null;
    reviewer: Parameters<typeof canEmailReviewer>[0];
    project: { notifyReviewerOnReply: boolean; organizationId: string };
  },
  readEmailCeiling: (organizationId: string) => Promise<{ allowed: boolean }>,
): Promise<ReviewerNotificationDropReason | null> {
  if (!canEmailReviewer(feedback.reviewer)) return "reviewer_unreachable";
  if (feedback.origin === "import") return "feedback_imported";
  if (feedback.videoId !== null) return "feedback_about_video";
  if (!feedback.project.notifyReviewerOnReply) return "replies_off";
  const ceiling = await readEmailCeiling(feedback.project.organizationId);
  if (!ceiling.allowed) return "email_ceiling_reached";
  return null;
}

function toReminder(title: string) {
  const flat = title.replace(/\s+/g, " ").trim();
  return flat.length > REMINDER_MAX_LENGTH
    ? `${flat.slice(0, REMINDER_MAX_LENGTH - 1).trimEnd()}…`
    : flat;
}

export type SendReviewerNotificationOutput = Awaited<
  ReturnType<typeof sendReviewerNotification>
>;
