import type {
  CommentAuthorKind,
  CommentVisibility,
} from "./comment-visibility";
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
  // The kind and the author of the deleted Comment, never its text. `id` is
  // the author's User, Reviewer or API token, null once that record is gone.
  "feedback.comment_deleted": {
    visibility: CommentVisibility;
    author: { kind: CommentAuthorKind; id: string | null; name: string };
  };
  // The fact only: who said the Reviewer's Reply needed no answer.
  "feedback.reply_not_needed": Record<string, never>;
};

export type ActivityEntryType = keyof ActivityEntryDataByType;
