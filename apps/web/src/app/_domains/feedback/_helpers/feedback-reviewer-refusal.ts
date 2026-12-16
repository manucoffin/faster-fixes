import { BadRequestError } from "@/server/errors/domain-errors";

// Why a Reviewer cannot be the author of a Feedback created through the API,
// told apart by every transport.

/** `reviewer_inactive`: the Reviewer is deactivated. */
export class FeedbackReviewerInactiveError extends BadRequestError {
  readonly reason = "reviewer_inactive" as const;
  readonly field = "reviewer" as const;

  constructor() {
    super("This Reviewer is deactivated. Restore them first.");
    this.name = "FeedbackReviewerInactiveError";
  }
}

/**
 * `reviewer_not_allowed`: the Reviewer was created by a Video or an import,
 * so no person of the website stands behind them.
 */
export class FeedbackReviewerNotAllowedError extends BadRequestError {
  readonly reason = "reviewer_not_allowed" as const;
  readonly field = "reviewer" as const;

  constructor() {
    super(
      "A Reviewer created by a Video or an import cannot author a Feedback. Name a Reviewer of the website.",
    );
    this.name = "FeedbackReviewerNotAllowedError";
  }
}
