import { mailer } from "@/lib/mailer/client";
import { NO_REPLY_EMAIL } from "@/lib/mailer/constants";
import { formatInstanceSender } from "@/lib/mailer/instance-name";
import { renderEmail } from "@/lib/mailer/render-email";
import {
  MemberReplyNotificationEmail,
  type MemberReplyNotificationEmailProps,
} from "@/lib/mailer/templates/member-reply-notification";
import type { Mailer } from "@/lib/mailer/types";
import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";
import { prisma } from "@workspace/db";
import { createElement } from "react";
import Markdown from "react-markdown";

import { buildFeedbackDashboardUrl } from "../_helpers/build-feedback-dashboard-url";
import { commentMarkdownOptions } from "../_helpers/comment-markdown-options";
import { toFeedbackReminder } from "../_helpers/feedback-reminder";
import { FEEDBACK_TITLE_TRANSCRIPT_SELECT } from "../_helpers/get-feedback-title";
import { parentAttachmentNamesSelect } from "./_attachment-read";

export type SendMemberReplyNotificationDeps = {
  db?: typeof prisma;
  mail?: Mailer;
  /** The instance URL the button points to, for a test that reads no environment. */
  baseUrl?: string;
};

/**
 * Runs when the window of the email to Members closes on a Feedback. Nothing
 * leaves when the Feedback is gone or no longer Awaiting reply. Otherwise it
 * takes the Reviewer's Replies written after the later of the conversation's
 * answered time and the last time Members were emailed about this Feedback,
 * and moves that time to the latest of them whether or not anything is sent,
 * so no Reply is announced twice and a Member assigned later receives nothing
 * for earlier ones. The recipients are the assignee and every User who wrote
 * a Reply on the Feedback, still Members of the Organization with their
 * switch on as the window closes; an Internal note makes no recipient and
 * there is no fallback. Outside the Email ceiling.
 */
export async function sendMemberReplyNotification(
  { feedbackId }: { feedbackId: string },
  { db = prisma, mail = mailer, baseUrl }: SendMemberReplyNotificationDeps = {},
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      id: true,
      videoId: true,
      description: true,
      recordingDurationMs: true,
      transcript: { select: FEEDBACK_TITLE_TRANSCRIPT_SELECT },
      awaitingReplySince: true,
      replyAnsweredAt: true,
      membersNotifiedAt: true,
      assigneeId: true,
      reviewer: { select: { name: true } },
      project: {
        select: {
          name: true,
          organizationId: true,
          organization: { select: { name: true } },
        },
      },
    },
  });
  if (!feedback) return { sent: false, reason: "feedback_gone" } as const;
  if (!feedback.awaitingReplySince) {
    return { sent: false, reason: "not_awaiting_reply" } as const;
  }

  const since = latest(feedback.replyAnsweredAt, feedback.membersNotifiedAt);
  const replies = await db.comment.findMany({
    where: {
      feedbackId,
      authorKind: "reviewer",
      visibility: "reviewer",
      ...(since && { createdAt: { gt: since } }),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      body: true,
      createdAt: true,
      attachments: parentAttachmentNamesSelect,
    },
  });
  const lastReply = replies.at(-1);
  if (!lastReply) return { sent: false, reason: "nothing_new" } as const;

  // Atomic: of two windows closing together, only one takes these Replies.
  const { count: claimed } = await db.feedback.updateMany({
    where: {
      id: feedbackId,
      OR: [
        { membersNotifiedAt: null },
        { membersNotifiedAt: { lt: lastReply.createdAt } },
      ],
    },
    data: { membersNotifiedAt: lastReply.createdAt },
  });
  if (claimed === 0) return { sent: false, reason: "nothing_new" } as const;

  const recipients = await readRecipients(db, {
    feedbackId,
    assigneeId: feedback.assigneeId,
    organizationId: feedback.project.organizationId,
  });
  if (recipients.length === 0) {
    return { sent: false, reason: "no_recipient" } as const;
  }

  const reviewerName = feedback.reviewer.name;
  const { html, text } = await renderEmail(
    createElement<MemberReplyNotificationEmailProps>(
      MemberReplyNotificationEmail,
      {
        reviewerName,
        projectName: feedback.project.name,
        feedbackReminder: toFeedbackReminder(feedback),
        replies: replies.map((reply) => ({
          id: reply.id,
          body: reply.body
            ? createElement(Markdown, commentMarkdownOptions, reply.body)
            : null,
          attachmentNames: reply.attachments.map(
            (attachment) => attachment.filename,
          ),
        })),
        feedbackUrl: buildFeedbackDashboardUrl(
          feedback,
          baseUrl === undefined ? {} : { baseUrl },
        ),
        organizationName: feedback.project.organization.name,
        notificationSettingsUrl: `${baseUrl ?? getAuthBaseUrl()}/organization?tab=notifications`,
      },
    ),
  );

  // One email per Member, settled one by one, so an address the mailer
  // refuses neither reveals nor blocks the others.
  const results = await Promise.allSettled(
    recipients.map((to) =>
      mail.emails.send({
        from: formatInstanceSender(NO_REPLY_EMAIL),
        to,
        subject: `${reviewerName} replied on ${feedback.project.name}`,
        body: html,
        text,
      }),
    ),
  );

  return {
    sent: true,
    replyCount: replies.length,
    delivered: results.filter((result) => result.status === "fulfilled").length,
    failed: results.filter((result) => result.status === "rejected").length,
  } as const;
}

/**
 * The assignee and every User who wrote a Reply on the Feedback, kept only if
 * still a Member of the Organization and if their switch is on, as distinct
 * addresses.
 */
async function readRecipients(
  db: typeof prisma,
  {
    feedbackId,
    assigneeId,
    organizationId,
  }: { feedbackId: string; assigneeId: string | null; organizationId: string },
) {
  const authors = await db.comment.findMany({
    where: {
      feedbackId,
      visibility: "reviewer",
      authorKind: "user",
      authorUserId: { not: null },
    },
    distinct: ["authorUserId"],
    select: { authorUserId: true },
  });
  const authorUserIds = authors.flatMap((author) =>
    author.authorUserId ? [author.authorUserId] : [],
  );
  if (!assigneeId && authorUserIds.length === 0) return [];

  const members = await db.member.findMany({
    where: {
      organizationId,
      emailOnReviewerReply: true,
      OR: [
        ...(assigneeId ? [{ id: assigneeId }] : []),
        ...(authorUserIds.length > 0
          ? [{ userId: { in: authorUserIds } }]
          : []),
      ],
    },
    select: { user: { select: { email: true } } },
  });

  return [
    ...new Set(
      members
        .map((member) => member.user.email.toLowerCase().trim())
        .filter(Boolean),
    ),
  ];
}

function latest(...dates: (Date | null)[]) {
  return dates.reduce<Date | null>(
    (max, date) => (date && (!max || date > max) ? date : max),
    null,
  );
}

export type SendMemberReplyNotificationOutput = Awaited<
  ReturnType<typeof sendMemberReplyNotification>
>;
