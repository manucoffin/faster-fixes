import type { FeedbackStatus } from "../_types/feedback-status";

// The dashboard's labels.
const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: "New",
  in_progress: "In Progress",
  resolved: "Resolved",
  archived: "Archived",
};

export function getFeedbackStatusLabel(status: FeedbackStatus) {
  return FEEDBACK_STATUS_LABELS[status];
}
