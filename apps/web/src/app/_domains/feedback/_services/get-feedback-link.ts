import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import { buildFeedbackLinkUrl } from "../_helpers/feedback-link";
import type { GetFeedbackLinkInput } from "./get-feedback-link.schema";

/**
 * The Feedback link of a Feedback about a page, rebuilt for any Member of its
 * Organization whatever the Role: every Member already reads and answers it.
 */
export async function getFeedbackLink(
  { feedbackId, userId }: GetFeedbackLinkInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      id: true,
      videoId: true,
      origin: true,
      reviewer: { select: { id: true, linkGeneration: true } },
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

  // A Video has its Share link instead, and an imported Reviewer no surface.
  if (feedback.videoId !== null || feedback.origin === "import") {
    throw new NotFoundError("This Feedback has no Feedback link.");
  }

  return {
    url: buildFeedbackLinkUrl({
      feedbackId: feedback.id,
      reviewerId: feedback.reviewer.id,
      linkGeneration: feedback.reviewer.linkGeneration,
    }),
  };
}

export type GetFeedbackLinkOutput = Awaited<ReturnType<typeof getFeedbackLink>>;
