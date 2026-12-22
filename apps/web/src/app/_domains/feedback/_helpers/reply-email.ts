import { z } from "zod";

/**
 * Whether a Reply posted now emails the Reviewer, or why not. It follows the
 * checks a Reviewer notification makes when its window closes.
 */
export const ReplyEmailCaseEnum = z.enum([
  "will_email",
  "imported",
  "reviewer_deactivated",
  "no_email",
  "emails_stopped",
  "share_link_replaced",
  "replies_off",
  "email_ceiling_reached",
]);
export type ReplyEmailCase = z.infer<typeof ReplyEmailCaseEnum>;

/** What a Reply of the team says about its Reviewer notification. */
export type ReplyEmailMark = "emailed" | "pending" | "not_emailed";

/**
 * The mark of a Comment, `null` on an Internal note and on a Reply of the
 * Reviewer, which no Reviewer notification carries.
 */
export function toReplyEmailMark(comment: {
  visibility: string;
  authorKind: string;
  notifiedAt: Date | null;
  notificationPending: boolean;
}): ReplyEmailMark | null {
  if (comment.visibility !== "reviewer" || comment.authorKind === "reviewer") {
    return null;
  }
  if (comment.notifiedAt) return "emailed";
  // The mark is cleared when the window closes, sent or not.
  if (comment.notificationPending) return "pending";
  return "not_emailed";
}
