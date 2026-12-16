import { areReviewerEmailsStopped } from "@/app/_domains/project";
import { getEmailCeiling } from "@/server/auth/subscription";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import { z } from "zod";

import {
  CommentAuthorKindEnum,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";
import {
  canDeleteComment,
  canEditComment,
  canRemoveFeedbackAttachment,
} from "../_helpers/comment-permissions";
import { FeedbackDueDateSchema } from "../_helpers/feedback-due-date";
import { FeedbackPriorityEnum } from "../_helpers/feedback-priority";
import { FeedbackStatusEnum } from "../_helpers/feedback-status";
import { type ReplyEmailCase, toReplyEmailMark } from "../_helpers/reply-email";
import { parentAttachmentsSelect, toAttachmentLinks } from "./_attachment-read";
import type { GetFeedbackConversationInput } from "./get-feedback-conversation.schema";

// Signed like the Screenshot: the inbox reads the conversation again as it is used.
const INBOX_ATTACHMENT_URL_EXPIRES_IN = 3600;

const FeedbackOriginEnum = z.enum(["widget", "video", "import", "api"]);
const ActorKindEnum = z.enum(["user", "reviewer", "api", "tracker", "system"]);

const CitedUserSchema = z
  .object({ id: z.string().nullable(), name: z.string() })
  .nullable();
const CitedLabelsSchema = z.array(
  z.object({ id: z.string(), name: z.string() }),
);
const CitedIssueSchema = z.object({
  tracker: z.enum(["github", "linear", "jira", "trello"]),
  issue: z.object({ key: z.string(), url: z.string() }),
});

const ActivityEntryContentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("feedback.created"),
    data: z.object({ origin: FeedbackOriginEnum }),
  }),
  z.object({
    type: z.literal("feedback.status_changed"),
    data: z.object({
      previousStatus: FeedbackStatusEnum,
      newStatus: FeedbackStatusEnum,
    }),
  }),
  z.object({
    type: z.literal("feedback.comment_deleted"),
    data: z.object({
      visibility: CommentVisibilityEnum,
      author: z.object({
        kind: CommentAuthorKindEnum,
        id: z.string().nullable(),
        name: z.string(),
      }),
    }),
  }),
  z.object({
    type: z.literal("feedback.assignee_changed"),
    data: z.object({
      previousAssignee: CitedUserSchema,
      newAssignee: CitedUserSchema,
    }),
  }),
  z.object({
    type: z.literal("feedback.priority_changed"),
    data: z.object({
      previousPriority: FeedbackPriorityEnum.nullable(),
      newPriority: FeedbackPriorityEnum.nullable(),
    }),
  }),
  z.object({
    type: z.literal("feedback.due_date_changed"),
    data: z.object({
      previousDueDate: FeedbackDueDateSchema.nullable(),
      newDueDate: FeedbackDueDateSchema.nullable(),
    }),
  }),
  z.object({
    type: z.literal("feedback.labels_changed"),
    data: z.object({ added: CitedLabelsSchema, removed: CitedLabelsSchema }),
  }),
  z.object({
    type: z.literal("feedback.description_edited"),
    data: z.object({}),
  }),
  z.object({
    type: z.literal("feedback.issue_link_created"),
    data: CitedIssueSchema,
  }),
  z.object({
    type: z.literal("feedback.issue_link_removed"),
    data: CitedIssueSchema,
  }),
  z.object({
    type: z.literal("feedback.recording_removed"),
    data: z.object({}),
  }),
  z.object({
    type: z.literal("feedback.attachment_removed"),
    data: z.object({
      filename: z.string(),
      parent: z.enum(["feedback", "comment"]),
    }),
  }),
  z.object({
    type: z.literal("feedback.reply_not_needed"),
    data: z.object({}),
  }),
]);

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
        },
      },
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
      select: {
        id: true,
        type: true,
        data: true,
        createdAt: true,
        actorKind: true,
        actorName: true,
        actorUser: { select: { name: true, members: currentMembership } },
        actorReviewer: { select: { name: true } },
        actorToken: { select: { name: true } },
      },
    }),
    readReplyEmailCase(feedback, readEmailCeiling),
  ]);

  const [feedbackAttachments, commentAttachments] = await Promise.all([
    toAttachmentLinks(feedback.attachments, INBOX_ATTACHMENT_URL_EXPIRES_IN),
    Promise.all(
      comments.map((comment) =>
        toAttachmentLinks(comment.attachments, INBOX_ATTACHMENT_URL_EXPIRES_IN),
      ),
    ),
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
    activityEntries: entries.flatMap((entry) => {
      const content = ActivityEntryContentSchema.safeParse(entry);
      // An entry of a type this detail does not draw yet is left out.
      if (!content.success) return [];
      return [
        {
          id: entry.id,
          createdAt: entry.createdAt,
          ...content.data,
          actor: {
            kind: ActorKindEnum.parse(entry.actorKind),
            // The current name while the record exists, the kept copy after.
            name:
              readCurrentMember(entry.actorUser)?.name ??
              entry.actorReviewer?.name ??
              entry.actorToken?.name ??
              entry.actorName,
          },
        },
      ];
    }),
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
    };
    project: { organizationId: string; notifyReviewerOnReply: boolean };
  },
  readEmailCeiling: (organizationId: string) => Promise<{ allowed: boolean }>,
): Promise<ReplyEmailCase> {
  const { reviewer, project } = feedback;
  if (feedback.origin === "import") return "imported";
  if (!reviewer.isActive) return "reviewer_deactivated";
  // A Reviewer of a Video is given no address in this slice.
  if (reviewer.email === null || feedback.origin === "video") {
    return "no_email";
  }
  if (areReviewerEmailsStopped(reviewer)) return "emails_stopped";
  if (!project.notifyReviewerOnReply) return "replies_off";
  const ceiling = await readEmailCeiling(project.organizationId);
  return ceiling.allowed ? "will_email" : "email_ceiling_reached";
}

function readCurrentMember<T extends { members: unknown[] }>(
  user: T | null,
): T | null {
  return user && user.members.length > 0 ? user : null;
}

export type GetFeedbackConversationOutput = Awaited<
  ReturnType<typeof getFeedbackConversation>
>;
