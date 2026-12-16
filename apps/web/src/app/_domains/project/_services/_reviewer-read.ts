import type { Prisma } from "@workspace/db/types";

import { ReviewerCreatedViaEnum } from "../_helpers/reviewer-created-via";
import { buildReviewerLink } from "../_helpers/reviewer-link";
import { canEmailReviewer } from "../_helpers/stop-link";

/**
 * The row a Reviewer read needs, shared by the list and the single read. The
 * token hash and the fingerprints are read to compute, never handed out.
 */
export const reviewerReadSelect = {
  id: true,
  name: true,
  email: true,
  isActive: true,
  createdVia: true,
  tokenEncrypted: true,
  stoppedEmailFingerprints: true,
  invitedAt: true,
  createdAt: true,
  updatedAt: true,
  project: { select: { id: true, name: true, domain: true } },
  video: { select: { id: true, title: true } },
} satisfies Prisma.ReviewerSelect;

type ReviewerReadRow = Prisma.ReviewerGetPayload<{
  select: typeof reviewerReadSelect;
}>;

/**
 * A Reviewer as the API hands it out: what brought them, whether an email
 * can reach them, and their Reviewer link. A Reviewer of a Video and the
 * import Reviewer have no link to show, whatever is stored.
 */
export function toReviewerRead({
  tokenEncrypted,
  stoppedEmailFingerprints,
  project: { domain, ...project },
  ...reviewer
}: ReviewerReadRow) {
  const createdVia = ReviewerCreatedViaEnum.parse(reviewer.createdVia);
  const hasLink = createdVia !== "video" && createdVia !== "import";

  return {
    ...reviewer,
    createdVia,
    project,
    receivesEmails: canEmailReviewer({
      isActive: reviewer.isActive,
      email: reviewer.email,
      stoppedEmailFingerprints,
    }),
    link: hasLink ? buildReviewerLink({ domain, tokenEncrypted }) : null,
  };
}

export type ReviewerRead = ReturnType<typeof toReviewerRead>;
