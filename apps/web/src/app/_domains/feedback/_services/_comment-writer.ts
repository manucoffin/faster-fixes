import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import type { prisma } from "@workspace/db";

import type { ActorOf } from "../_types/actor";

// Who writes in a conversation, and the reach each kind of writer has: a
// Member writes in their Organization, an API token in the Projects it
// covers. Shared by the create, edit and delete services.

export type CommentWriter =
  | { actor: ActorOf<"user"> }
  | {
      actor: ActorOf<"api">;
      /** The Projects the token covers: outside them a Feedback is missing. */
      projectIds: string[];
    };

/**
 * A writer acting on one Comment. The token names the Feedback of its request
 * path, so a Comment of another Feedback answers as a missing one.
 */
export type CommentEditor =
  | { actor: ActorOf<"user"> }
  | { actor: ActorOf<"api">; projectIds: string[]; feedbackId: string };

/** The name a token is copied under when it is gone before the write lands. */
const DELETED_TOKEN_NAME = "Deleted token";

/** The name a token is copied under, as an author or an Actor. */
export async function readTokenName(db: typeof prisma, apiTokenId: string) {
  const token = await db.agentToken.findUnique({
    where: { id: apiTokenId },
    select: { name: true },
  });
  return token?.name ?? DELETED_TOKEN_NAME;
}

/** The Member's Role and the name they write under; anyone else is refused. */
export async function readMembership(
  db: typeof prisma,
  organizationId: string,
  userId: string,
) {
  const membership = await db.member.findFirst({
    where: { organizationId, userId },
    select: { role: true, user: { select: { name: true, email: true } } },
  });
  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }
  return {
    role: membership.role,
    name: membership.user.name || membership.user.email,
  };
}

/**
 * Checks the writer may write under the Feedback and returns the name the
 * Comment keeps a copy of, with the Feedback's Reviewer and Organization.
 */
export async function authorizeFeedbackWrite(
  db: typeof prisma,
  feedbackId: string,
  writer: CommentWriter,
) {
  if ("projectIds" in writer) {
    const feedback = await db.feedback.findFirst({
      where: { id: feedbackId, projectId: { in: writer.projectIds } },
      select: {
        reviewerId: true,
        project: { select: { organizationId: true } },
      },
    });
    if (!feedback) {
      throw new NotFoundError("Feedback not found.");
    }
    return {
      name: await readTokenName(db, writer.actor.apiTokenId),
      reviewerId: feedback.reviewerId,
      organizationId: feedback.project.organizationId,
    };
  }

  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      reviewerId: true,
      project: { select: { organizationId: true } },
    },
  });
  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }
  const { name } = await readMembership(
    db,
    feedback.project.organizationId,
    writer.actor.userId,
  );
  return {
    name,
    reviewerId: feedback.reviewerId,
    organizationId: feedback.project.organizationId,
  };
}

const writableCommentSelect = {
  feedbackId: true,
  body: true,
  visibility: true,
  authorKind: true,
  authorUserId: true,
  authorReviewerId: true,
  authorTokenId: true,
  authorName: true,
  feedback: { select: { project: { select: { organizationId: true } } } },
} as const;

/**
 * The Comment an editor acts on, with the editor's name and, for a Member,
 * their Role. A Comment out of the editor's reach answers as a missing one.
 */
export async function findCommentForEditor(
  db: typeof prisma,
  commentId: string,
  editor: CommentEditor,
) {
  if ("feedbackId" in editor) {
    const comment = await db.comment.findFirst({
      where: {
        id: commentId,
        feedbackId: editor.feedbackId,
        feedback: { projectId: { in: editor.projectIds } },
      },
      select: writableCommentSelect,
    });
    if (!comment) {
      throw new NotFoundError("Comment not found.");
    }
    return {
      comment,
      editor: {
        actor: editor.actor,
        name: await readTokenName(db, editor.actor.apiTokenId),
      },
    };
  }

  const { actor } = editor;
  const comment = await db.comment.findUnique({
    where: { id: commentId },
    select: writableCommentSelect,
  });
  if (!comment) {
    throw new NotFoundError("Comment not found.");
  }
  const membership = await readMembership(
    db,
    comment.feedback.project.organizationId,
    actor.userId,
  );
  return {
    comment,
    editor: { actor, role: membership.role, name: membership.name },
  };
}
