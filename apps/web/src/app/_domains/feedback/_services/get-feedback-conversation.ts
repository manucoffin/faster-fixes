import { areReviewerEmailsStopped } from "@/app/_domains/project";
import { getEmailCeiling } from "@/server/auth/subscription";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  CommentAuthorKindEnum,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";
import {
  canDeleteComment,
  canEditComment,
  canRemoveFeedbackAttachment,
} from "../_helpers/comment-permissions";
import { type ReplyEmailCase, toReplyEmailMark } from "../_helpers/reply-email";
import {
  activityEntryReadSelect,
  FeedbackOriginEnum,
  toActivityEntryReads,
} from "./_activity-read";
import { parentAttachmentsSelect, toAttachmentLinks } from "./_attachment-read";
import type { GetFeedbackConversationInput } from "./get-feedback-conversation.schema";

// Signed like the Screenshot: the inbox reads the conversation again as it is used.
const INBOX_ATTACHMENT_URL_EXPIRES_IN = 3600;

/**
 * The conversation of a Feedback as a Member reads it: its Comments, both
 * visibilities, and its Activity entries, each oldest first, with what the
 * detail needs to draw the creation of a Feedback recorded before the
 * Activity existed, and what the reading Member may do to each Comment. A User
 * is named by their current name while they are a Member of the Organization,
 * and by the copy kept at writing once they left or are gone. It also says
 * whether a Reply posted now emails the Reviewer, and on each Reply of the
 * team whether its Reviewer notification left. The Feedback and each Comment
 * carry their `ready` Attachments, each with a signed read forcing a download.
 * A Member's Comment and Activity entry name the MCP client they acted
 * through, `null` for a change made in the dashboard.
 */
export async function getFeedbackConversation(
  { feedbackId, userId }: GetFeedbackConversationInput & { userId: string },
  db: typeof prisma = prisma,
  readEmailCeiling: (
    organizationId: string,
  ) => Promise<{ allowed: boolean }> = (organizationId) =>
    getEmailCeiling(organizationId, db),
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      createdAt: true,
      origin: true,
      awaitingReplySince: true,
      attachments: parentAttachmentsSelect,
      reviewer: {
        select: {
          name: true,
          isActive: true,
          email: true,
          stoppedEmailFingerprints: true,
          videoShareTokenHash: true,
        },
      },
      video: { select: { shareTokenHash: true } },
      project: {
        select: { organizationId: true, notifyReviewerOnReply: true },
      },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
    select: { role: true },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }
  const actor = { kind: "user" as const, userId };

  // Selected on a User so that one who left the Organization reads as gone.
  const currentMembership = {
    where: { organizationId: feedback.project.organizationId },
    select: { id: true },
    take: 1,
  };
  const order = [{ createdAt: "asc" as const }, { id: "asc" as const }];

  const [comments, entries, replyEmail] = await Promise.all([
    db.comment.findMany({
      where: { feedbackId },
      orderBy: order,
      select: {
        id: true,
        visibility: true,
        body: true,
        editedAt: true,
        createdAt: true,
        authorKind: true,
        authorUserId: true,
        authorTokenId: true,
        authorName: true,
        authorClientName: true,
        authorUser: {
          select: { name: true, image: true, members: currentMembership },
        },
        authorReviewer: { select: { name: true } },
        notifiedAt: true,
        notificationPending: true,
        attachments: parentAttachmentsSelect,
      },
    }),
    db.activityEntry.findMany({
      where: { feedbackId },
      orderBy: order,
      select: activityEntryReadSelect,
    }),
    readReplyEmailCase(feedback, readEmailCeiling),
  ]);

  const [feedbackAttachments, commentAttachments, activityEntries] =
    await Promise.all([
      toAttachmentLinks(feedback.attachments, INBOX_ATTACHMENT_URL_EXPIRES_IN),
      Promise.all(
        comments.map((comment) =>
          toAttachmentLinks(
            comment.attachments,
            INBOX_ATTACHMENT_URL_EXPIRES_IN,
          ),
        ),
      ),
      toActivityEntryReads(entries, feedback.project.organizationId, db),
    ]);

  return {
    feedback: {
      createdAt: feedback.createdAt,
      origin: FeedbackOriginEnum.parse(feedback.origin),
      reviewerName: feedback.reviewer.name,
      // Null when the Feedback is not Awaiting reply.
      awaitingReplySince: feedback.awaitingReplySince,
      replyEmail,
      attachments: feedbackAttachments,
      permissions: {
        removeAttachment: canRemoveFeedbackAttachment(membership.role),
      },
    },
    comments: comments.map((comment, index) => {
      const authorUser = readCurrentMember(comment.authorUser);
      return {
        id: comment.id,
        visibility: CommentVisibilityEnum.parse(comment.visibility),
        body: comment.body,
        editedAt: comment.editedAt,
        createdAt: comment.createdAt,
        author: {
          kind: CommentAuthorKindEnum.parse(comment.authorKind),
          name:
            authorUser?.name ??
            comment.authorReviewer?.name ??
            comment.authorName,
          image: authorUser?.image ?? null,
          clientName: readClientName(
            comment.authorKind,
            comment.authorClientName,
          ),
        },
        attachments: commentAttachments[index] ?? [],
        permissions: {
          edit: canEditComment(comment, actor),
          delete: canDeleteComment(comment, { actor, role: membership.role }),
          // Who may delete a Comment may take one of its files out alone.
          removeAttachment: canDeleteComment(comment, {
            actor,
            role: membership.role,
          }),
        },
        email: toReplyEmailMark(comment),
        notifiedAt: comment.notifiedAt,
      };
    }),
    activityEntries: activityEntries.map(
      ({ feedbackId: _, actor, ...entry }) => ({
        ...entry,
        actor: {
          kind: actor.kind,
          name: actor.name,
          clientName: actor.kind === "user" ? actor.clientName : null,
        },
      }),
    ),
  };
}

/**
 * The checks of a Reviewer notification, in the order its window judges
 * them, read before the Reply is written. The Email ceiling is asked last,
 * since it is the one check that queries.
 */
async function readReplyEmailCase(
  feedback: {
    origin: string;
    reviewer: {
      isActive: boolean;
      email: string | null;
      stoppedEmailFingerprints: string[];
      videoShareTokenHash: string | null;
    };
    video: { shareTokenHash: string } | null;
    project: { organizationId: string; notifyReviewerOnReply: boolean };
  },
  readEmailCeiling: (organizationId: string) => Promise<{ allowed: boolean }>,
): Promise<ReplyEmailCase> {
  const { reviewer, project, video } = feedback;
  if (feedback.origin === "import") return "imported";
  if (!reviewer.isActive) return "reviewer_deactivated";
  if (reviewer.email === null) return "no_email";
  if (areReviewerEmailsStopped(reviewer)) return "emails_stopped";
  // An email would hand them a Share link they were not given.
  if (video && reviewer.videoShareTokenHash !== video.shareTokenHash) {
    return "share_link_replaced";
  }
  if (!project.notifyReviewerOnReply) return "replies_off";
  const ceiling = await readEmailCeiling(project.organizationId);
  return ceiling.allowed ? "will_email" : "email_ceiling_reached";
}

// Only a Member writes through an MCP client.
function readClientName(authorKind: string, clientName: string | null) {
  return authorKind === "user" ? clientName : null;
}

function readCurrentMember<T extends { members: unknown[] }>(
  user: T | null,
): T | null {
  return user && user.members.length > 0 ? user : null;
}

export type GetFeedbackConversationOutput = Awaited<
  ReturnType<typeof getFeedbackConversation>
>;
