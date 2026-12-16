import { BadRequestError } from "@/server/errors/domain-errors";

/**
 * `reviewer_has_no_link`: a new link or an invite is asked for a Reviewer of
 * a Video, whose browser holds its secret, or for the import Reviewer, who is
 * no person to hand a link to.
 */
export class ReviewerHasNoLinkError extends BadRequestError {
  readonly reason = "reviewer_has_no_link" as const;

  constructor() {
    super("This reviewer has no reviewer link to replace or send.");
  }
}

/** Whether a Reviewer came by a path that gives them no Reviewer link. */
export function hasNoReviewerLink(createdVia: string) {
  return createdVia === "video" || createdVia === "import";
}
