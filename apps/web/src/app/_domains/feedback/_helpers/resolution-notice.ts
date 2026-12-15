import type { FeedbackStatus } from "../_types/feedback-status";

/** Whether this Status change really makes the Feedback `resolved`. */
export function becomesResolved(
  previousStatus: FeedbackStatus,
  status: FeedbackStatus,
) {
  return previousStatus !== "resolved" && status === "resolved";
}

/**
 * The resolution notice mark a Status write carries: set when the Feedback
 * really becomes `resolved` and the change is announced, cleared when it
 * leaves it, untouched otherwise, so resolving a resolved Feedback again
 * announces nothing new.
 */
export function toResolutionNoticeOnStatusChange(
  previousStatus: FeedbackStatus,
  status: FeedbackStatus,
  announce = true,
) {
  if (becomesResolved(previousStatus, status)) {
    return { resolutionNoticePending: announce };
  }
  if (previousStatus === "resolved" && status !== "resolved") {
    return { resolutionNoticePending: false };
  }
  return {};
}
