import type { FeedbackStatus } from "./feedback-status";

/** Where a Feedback came from, as stored on it. */
export type FeedbackOrigin = "widget" | "video" | "import";

/** The data each Activity entry type carries, by type. */
export type ActivityEntryDataByType = {
  "feedback.created": { origin: FeedbackOrigin };
  "feedback.status_changed": {
    previousStatus: FeedbackStatus;
    newStatus: FeedbackStatus;
  };
};

export type ActivityEntryType = keyof ActivityEntryDataByType;
