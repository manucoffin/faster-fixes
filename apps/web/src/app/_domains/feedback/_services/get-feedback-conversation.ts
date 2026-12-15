import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import { z } from "zod";

import { CommentVisibilityEnum } from "../_helpers/comment-visibility";
import { FeedbackStatusEnum } from "../_helpers/feedback-status";
import type { GetFeedbackConversationInput } from "./get-feedback-conversation.schema";

const FeedbackOriginEnum = z.enum(["widget", "video", "import"]);
const CommentAuthorKindEnum = z.enum(["user", "reviewer", "api"]);
const ActorKindEnum = z.enum(["user", "reviewer", "api", "tracker", "system"]);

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
]);

/**
 * The conversation of a Feedback as a Member reads it: its Comments, both
 * visibilities, and its Activity entries, each oldest first, with what the
 * detail needs to draw the creation of a Feedback recorded before the
 * Activity existed.
 */
export async function getFeedbackConversation(
  { feedbackId, userId }: GetFeedbackConversationInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      createdAt: true,
      origin: true,
      reviewer: { select: { name: true } },
      project: { select: { organizationId: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const order = [{ createdAt: "asc" as const }, { id: "asc" as const }];

  const [comments, entries] = await Promise.all([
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
        authorName: true,
        authorUser: { select: { name: true, image: true } },
        authorReviewer: { select: { name: true } },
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
        actorUser: { select: { name: true } },
        actorReviewer: { select: { name: true } },
        actorToken: { select: { name: true } },
      },
    }),
  ]);

  return {
    feedback: {
      createdAt: feedback.createdAt,
      origin: FeedbackOriginEnum.parse(feedback.origin),
      reviewerName: feedback.reviewer.name,
    },
    comments: comments.map((comment) => ({
      id: comment.id,
      visibility: CommentVisibilityEnum.parse(comment.visibility),
      body: comment.body,
      editedAt: comment.editedAt,
      createdAt: comment.createdAt,
      author: {
        kind: CommentAuthorKindEnum.parse(comment.authorKind),
        // The kept copy stands in once the User is gone.
        name:
          comment.authorUser?.name ??
          comment.authorReviewer?.name ??
          comment.authorName,
        image: comment.authorUser?.image ?? null,
      },
    })),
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
              entry.actorUser?.name ??
              entry.actorReviewer?.name ??
              entry.actorToken?.name ??
              entry.actorName,
          },
        },
      ];
    }),
  };
}

export type GetFeedbackConversationOutput = Awaited<
  ReturnType<typeof getFeedbackConversation>
>;
