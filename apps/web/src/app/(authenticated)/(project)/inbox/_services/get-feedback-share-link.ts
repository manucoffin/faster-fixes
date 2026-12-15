import { decryptShareLinkSecret } from "@/app/_domains/video/_helpers/share-link-secret";
import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { getAppUrl } from "@/utils/url/get-app-url";
import { prisma } from "@workspace/db";
import type { GetFeedbackShareLinkInput } from "./get-feedback-share-link.schema";

/**
 * The Share link of the Video a Feedback is about, opening the page on that
 * Feedback, for any Member of its Organization whatever the Role: the Share
 * link page is where its Reviewer reads and posts Replies.
 */
export async function getFeedbackShareLink(
  { feedbackId, userId }: GetFeedbackShareLinkInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      id: true,
      video: { select: { shareTokenEncrypted: true } },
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

  if (!feedback.video) {
    throw new NotFoundError("This Feedback is not about a Video.");
  }

  let secret: string;
  try {
    secret = decryptShareLinkSecret(feedback.video.shareTokenEncrypted);
  } catch {
    // Encrypted under a since-rotated auth secret: the link still works for
    // its holders, the dashboard just cannot show it.
    throw new PreconditionFailedError(
      "This Share link can no longer be shown. Replace it from the Video page.",
    );
  }

  const url = new URL(`/review/${encodeURIComponent(secret)}`, getAppUrl());
  url.searchParams.set("feedback", feedback.id);
  return { url: url.toString() };
}

export type GetFeedbackShareLinkOutput = Awaited<
  ReturnType<typeof getFeedbackShareLink>
>;
