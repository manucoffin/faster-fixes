import type {
  CommentAuthorKind,
  CommentVisibility,
} from "./comment-visibility";
import type { FeedbackPriority } from "../_helpers/feedback-priority";
import type { FeedbackStatus } from "./feedback-status";
import type { ActorOf } from "./actor";

type Tracker = ActorOf<"tracker">["tracker"];

/** A Member as an Activity entry cites them: their User, and a copy of the name. */
export type ActivityCitedUser = { id: string | null; name: string };

/** A Label as an Activity entry cites it: its id, and a copy of its name then. */
export type ActivityCitedLabel = { id: string; name: string };

/**
 * The Issue an Issue link points to: `key` as the Tracker shows it (`#12`,
 * `ENG-4`, `PAY-7`, a Trello card's short link) and its URL.
 */
export type ActivityCitedIssue = {
  tracker: Tracker;
  issue: { key: string; url: string };
};

/** Where a Feedback came from, as stored on it. */
export type FeedbackOrigin = "widget" | "video" | "import" | "api";

/** The data each Activity entry type carries, by type. */
export type ActivityEntryDataByType = {
  "feedback.created": { origin: FeedbackOrigin };
  "feedback.status_changed": {
    previousStatus: FeedbackStatus;
    newStatus: FeedbackStatus;
  };
  // The kind and the author of the deleted Comment, never its text. `id` is
  // the author's User, Reviewer or API token, null once that record is gone.
  // `clientName` is the MCP client a User wrote through, absent otherwise.
  "feedback.comment_deleted": {
    visibility: CommentVisibility;
    author: {
      kind: CommentAuthorKind;
      id: string | null;
      name: string;
      clientName?: string;
    };
  };
  // Null on either side for no assignee. `id` is the assignee's User.
  "feedback.assignee_changed": {
    previousAssignee: ActivityCitedUser | null;
    newAssignee: ActivityCitedUser | null;
  };
  // Null on either side for no Priority. The word, never the stored number.
  "feedback.priority_changed": {
    previousPriority: FeedbackPriority | null;
    newPriority: FeedbackPriority | null;
  };
  // `YYYY-MM-DD` on either side, null for no due date. Never an instant.
  "feedback.due_date_changed": {
    previousDueDate: string | null;
    newDueDate: string | null;
  };
  // What the change put on and took off, never the whole list. A later
  // rename or deletion of a Label leaves these copies as they were.
  "feedback.labels_changed": {
    added: ActivityCitedLabel[];
    removed: ActivityCitedLabel[];
  };
  // The fact only, never the text.
  "feedback.description_edited": Record<string, never>;
  "feedback.issue_link_created": ActivityCitedIssue;
  "feedback.issue_link_removed": ActivityCitedIssue;
  "feedback.recording_removed": Record<string, never>;
  // An Attachment removed alone, never one deleted with its parent: the copy
  // of its file name, and whether it was on the Feedback or on a Comment.
  "feedback.attachment_removed": {
    filename: string;
    parent: "feedback" | "comment";
  };
  // The fact only: who said the Reviewer's Reply needed no answer.
  "feedback.reply_not_needed": Record<string, never>;
};

export type ActivityEntryType = keyof ActivityEntryDataByType;
