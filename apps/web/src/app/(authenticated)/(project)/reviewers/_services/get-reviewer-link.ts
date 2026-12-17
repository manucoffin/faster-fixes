import { isAllowedOrigin } from "@/app/_domains/project/_helpers/is-allowed-origin";
import {
  buildReviewerLink,
  parsePastedUrl,
} from "@/app/_domains/project/_helpers/reviewer-link";
import {
  BadRequestError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

import {
  authorizeReviewerWrite,
  type ReviewerWriter,
} from "@/app/_domains/project/_services/_reviewer-writer";
import type { GetReviewerLinkInput } from "./get-reviewer-link.schema";
import { ReviewerLinkUnavailableError } from "@/app/_domains/project/_helpers/reviewer-link-unavailable-error";

/**
 * The Reviewer link of a Widget Reviewer, rebuilt on its Project's domain, or
 * on the page `url` names when it is on one of the Project's Allowed origins.
 * The same token every time, until "New link". Only an `owner` or `admin`, or
 * an API token covering the Project, may read it.
 */
export async function getReviewerLink(
  {
    reviewerId,
    url: pastedUrl,
    ...writer
  }: GetReviewerLinkInput & ReviewerWriter,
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

  const url = pastedUrl === undefined ? undefined : parsePastedUrl(pastedUrl);
  if (url === null) {
    throw new BadRequestError("Enter a URL starting with http:// or https://.");
  }
  // The same check as the Widget routes, so a token is never handed out for
  // a page where the Widget would refuse it. Its own code lets the dialog
  // point at the Settings.
  if (url && !isAllowedOrigin(url.href, project)) {
    throw new PreconditionFailedError(
      "This URL is not one of the project's allowed origins. Add it under Extra origins in Settings.",
    );
  }

  const shareUrl = buildReviewerLink({
    domain: project.domain,
    tokenEncrypted: reviewer.tokenEncrypted,
    url,
  });

  if (!shareUrl) {
    throw new ReviewerLinkUnavailableError();
  }

  return { id: reviewerId, shareUrl };
}

export type GetReviewerLinkOutput = Awaited<ReturnType<typeof getReviewerLink>>;
