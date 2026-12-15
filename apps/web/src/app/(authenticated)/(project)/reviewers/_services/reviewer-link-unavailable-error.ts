import { BadRequestError } from "@/server/errors/domain-errors";

/**
 * `reviewer_link_unavailable`: the Reviewer token cannot be rebuilt, because
 * the Reviewer was created before it was stored encrypted or because the
 * stored value no longer decrypts. Its link still works; only "New link"
 * makes one that can be shown again.
 */
export class ReviewerLinkUnavailableError extends BadRequestError {
  readonly reason = "reviewer_link_unavailable" as const;

  constructor() {
    super("This link cannot be shown again. Generate a new link to share it.");
  }
}
