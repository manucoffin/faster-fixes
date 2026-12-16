import { buildReviewerLink } from "@/app/_domains/project/_helpers/reviewer-link";
import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "@/app/_domains/project/_services/_reviewer-writer";
import type { GetReviewerLinkInput } from "./get-reviewer-link.schema";
import { ReviewerLinkUnavailableError } from "@/app/_domains/project/_helpers/reviewer-link-unavailable-error";

/**
 * The Reviewer link of a Widget Reviewer, rebuilt on its Project's domain.
 * The same link every time, until "New link". Only an `owner` or `admin`, or
 * an API token covering the Project, may read it.
 */
export async function getReviewerLink(
  { reviewerId, ...writer }: GetReviewerLinkInput & ReviewerWriter,
  db: typeof prisma = prisma,
) {
  const reviewer = await db.reviewer.findUnique({
    where: { id: reviewerId },
    select: { projectId: true, videoId: true, tokenEncrypted: true },
  });

  // A Reviewer of a Video holds a browser secret, not a link a User hands out.
  if (!reviewer || reviewer.videoId !== null) {
    throw new NotFoundError("Reviewer not found.");
  }

  const project = await authorizeReviewerWrite(db, reviewer.projectId, writer);

  const shareUrl = buildReviewerLink({
    domain: project.domain,
    tokenEncrypted: reviewer.tokenEncrypted,
  });

  if (!shareUrl) {
    throw new ReviewerLinkUnavailableError();
  }

  return { id: reviewerId, shareUrl };
}

export type GetReviewerLinkOutput = Awaited<ReturnType<typeof getReviewerLink>>;
