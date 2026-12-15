import { z } from "zod";

// "internal" is an Internal note, read by the Organization alone; "reviewer"
// is a Reply, also read by the Feedback's Reviewer. The DB column is a
// free-form String, so this Zod enum is the only runtime validator.
export const CommentVisibilityEnum = z.enum(["internal", "reviewer"]);

// The Actors that may author a Comment.
export const CommentAuthorKindEnum = z.enum(["user", "reviewer", "api"]);

export const COMMENT_BODY_MAX_LENGTH = 10_000;

/**
 * The body rules of every Comment, checked by each service as well as by the
 * schemas, so every transport shares them: a body may be empty only when the
 * Comment carries at least one Attachment. Returns the message of the broken
 * rule, or null.
 */
export function commentBodyError(
  body: string,
  attachmentCount = 0,
): string | null {
  if (body.trim().length === 0 && attachmentCount === 0) {
    return "Write a comment first.";
  }
  if (body.length > COMMENT_BODY_MAX_LENGTH) {
    return "A comment is 10,000 characters at most.";
  }
  return null;
}
