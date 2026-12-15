import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { CommentVisibilityEnum } from "../_helpers/comment-visibility";
import type { ListCommentsInput } from "./list-comments.schema";

/**
 * The conversation of a Feedback as a Member reads it: both visibilities,
 * oldest first.
 */
export async function listComments(
  { feedbackId, userId }: ListCommentsInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { project: { select: { organizationId: true } } },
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

  const comments = await db.comment.findMany({
    where: { feedbackId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      visibility: true,
      body: true,
      editedAt: true,
      createdAt: true,
      authorKind: true,
      authorName: true,
      authorUser: { select: { name: true, image: true } },
    },
  });

  return comments.map((comment) => ({
    id: comment.id,
    visibility: CommentVisibilityEnum.parse(comment.visibility),
    body: comment.body,
    editedAt: comment.editedAt,
    createdAt: comment.createdAt,
    author: {
      kind: comment.authorKind,
      // The kept copy stands in once the User is gone.
      name: comment.authorUser?.name ?? comment.authorName,
      image: comment.authorUser?.image ?? null,
    },
  }));
}

export type ListCommentsOutput = Awaited<ReturnType<typeof listComments>>;
