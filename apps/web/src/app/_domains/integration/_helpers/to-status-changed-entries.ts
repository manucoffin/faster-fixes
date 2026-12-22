import type { FeedbackStatus } from "@/app/_domains/feedback";

/**
 * The `feedback.status_changed` Activity entries of a guarded Status write:
 * one per Feedback written, none for a Feedback whose Status was re-set to
 * itself.
 */
export function toStatusChangedEntries(
  written: { id: string; previousStatus: FeedbackStatus }[],
  status: FeedbackStatus,
) {
  return written
    .filter(({ previousStatus }) => previousStatus !== status)
    .map(({ id, previousStatus }) => ({
      feedbackId: id,
      type: "feedback.status_changed" as const,
      data: { previousStatus, newStatus: status },
    }));
}
