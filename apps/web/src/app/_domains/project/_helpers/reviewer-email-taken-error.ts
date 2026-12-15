import { ConflictError } from "@/server/errors/domain-errors";

type ExistingReviewer = { id: string; name: string; isActive: boolean };

/**
 * `reviewer_email_taken`: the address belongs to another Widget Reviewer of
 * the Project. Names that Reviewer, and says when it is revoked, so the
 * Member restores it rather than creating a duplicate.
 */
export class ReviewerEmailTakenError extends ConflictError {
  readonly reason = "reviewer_email_taken" as const;

  readonly existingReviewer: ExistingReviewer;

  constructor({ id, name, isActive }: ExistingReviewer) {
    super(
      isActive
        ? `${name} already uses this email address.`
        : `${name} already uses this email address and is revoked. Restore them instead.`,
    );
    this.existingReviewer = { id, name, isActive };
  }
}
