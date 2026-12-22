import type { FeedbackStatus } from "../_types/feedback-status";

// The Statuses whose arrival ends Awaiting reply. Reopening or restoring does
// nothing.
const AWAITING_REPLY_ENDING_STATUSES: readonly FeedbackStatus[] = [
  "resolved",
  "archived",
];

/** The Feedback columns of an answered conversation: the state ends now. */
export function toAwaitingReplyEnd(at: Date) {
  return { awaitingReplySince: null, replyAnsweredAt: at };
}

/**
 * The Awaiting reply columns a Status write carries: the state ends when the
 * Status really changes to `resolved` or Archived, whoever the Actor, and a
 * re-set of the Status it already has leaves it alone.
 */
export function toAwaitingReplyOnStatusChange(
  previousStatus: FeedbackStatus,
  status: FeedbackStatus,
  at: Date,
) {
  if (previousStatus === status) return {};
  if (!AWAITING_REPLY_ENDING_STATUSES.includes(status)) return {};
  return toAwaitingReplyEnd(at);
}
