import { formatDueDate } from "@/app/_domains/feedback/_helpers/feedback-due-date";
import { getFeedbackPriorityLabel } from "@/app/_domains/feedback/_helpers/feedback-priority";
import { getFeedbackStatusLabel } from "@/app/_domains/feedback/_helpers/feedback-status-label";

import {
  type ConversationActivityEntry,
  listActivityActorNames,
  nameWithClient,
} from "./conversation-timeline";

const CREATION_BY_ORIGIN = {
  widget: "Sent from the Widget",
  video: "Left on the Video",
  import: "Imported",
  api: "Created through the API",
} as const;

const COMMENT_KIND_BY_VISIBILITY = {
  internal: "Internal note",
  reviewer: "Reply",
} as const;

// The word each Tracker uses for the Issue it holds.
const ISSUE_BY_TRACKER = {
  github: "GitHub issue",
  linear: "Linear issue",
  jira: "Jira issue",
  trello: "Trello card",
} as const;

/** The system line of one Activity entry, naming its Actor. */
export function describeActivityEntry(entry: ConversationActivityEntry) {
  // The line already says "through the API": "via API" would say it twice.
  if (entry.type === "feedback.created" && entry.data.origin === "api") {
    return `${describeChange(entry)} · ${entry.actor.name}`;
  }
  return `${describeChange(entry)} ${describeActor(entry.actor)}`;
}

/** The line of a folded run of entries: how many, and by whom. */
export function describeActivityRun(entries: ConversationActivityEntry[]) {
  return `${entries.length} changes by ${listActivityActorNames(entries).join(", ")}`;
}

function describeChange(entry: ConversationActivityEntry) {
  switch (entry.type) {
    case "feedback.created":
      return CREATION_BY_ORIGIN[entry.data.origin];
    case "feedback.status_changed":
      return `Status changed from ${getFeedbackStatusLabel(entry.data.previousStatus)} to ${getFeedbackStatusLabel(entry.data.newStatus)}`;
    case "feedback.comment_deleted": {
      const kind = COMMENT_KIND_BY_VISIBILITY[entry.data.visibility];
      const { author } = entry.data;
      // An author removing their own Comment is named once.
      return author.name === entry.actor.name
        ? `${kind} deleted`
        : `${kind} by ${nameWithClient(author)} deleted`;
    }
    case "feedback.assignee_changed": {
      const { previousAssignee, newAssignee } = entry.data;
      if (newAssignee && previousAssignee) {
        return `Reassigned from ${previousAssignee.name} to ${newAssignee.name}`;
      }
      if (newAssignee) return `Assigned to ${newAssignee.name}`;
      return `Unassigned ${previousAssignee?.name ?? "the Feedback"}`;
    }
    case "feedback.priority_changed": {
      const { previousPriority, newPriority } = entry.data;
      if (newPriority && previousPriority) {
        return `Priority changed from ${getFeedbackPriorityLabel(previousPriority)} to ${getFeedbackPriorityLabel(newPriority)}`;
      }
      if (newPriority) {
        return `Priority set to ${getFeedbackPriorityLabel(newPriority)}`;
      }
      return "Priority removed";
    }
    case "feedback.due_date_changed": {
      const { previousDueDate, newDueDate } = entry.data;
      if (newDueDate && previousDueDate) {
        return `Due date changed from ${formatDueDate(previousDueDate)} to ${formatDueDate(newDueDate)}`;
      }
      if (newDueDate) return `Due date set to ${formatDueDate(newDueDate)}`;
      return "Due date removed";
    }
    case "feedback.labels_changed":
      return describeLabelsChange(entry.data);
    case "feedback.description_edited":
      return "Description edited";
    case "feedback.issue_link_created":
      return `${describeIssue(entry.data)} created`;
    case "feedback.issue_link_removed":
      return `${describeIssue(entry.data)} removed`;
    case "feedback.recording_removed":
      return "Recording removed";
    case "feedback.attachment_removed":
      return entry.data.parent === "feedback"
        ? `${entry.data.filename} removed from the Feedback`
        : `${entry.data.filename} removed from a comment`;
    case "feedback.reply_not_needed":
      return "Marked as no reply needed";
  }
}

// Each Label by the name it had when the entry was written.
function describeLabelsChange({
  added,
  removed,
}: {
  added: { name: string }[];
  removed: { name: string }[];
}) {
  const names = (labels: { name: string }[]) =>
    labels.map((label) => label.name).join(", ");
  const parts = [
    added.length > 0 && `Labels added: ${names(added)}`,
    removed.length > 0 && `Labels removed: ${names(removed)}`,
  ].filter(Boolean);
  return parts.join("; ");
}

// A Trello card is named by its kind alone: its short link means nothing to a reader.
function describeIssue({
  tracker,
  issue,
}: {
  tracker: keyof typeof ISSUE_BY_TRACKER;
  issue: { key: string };
}) {
  return tracker === "trello"
    ? ISSUE_BY_TRACKER.trello
    : `${ISSUE_BY_TRACKER[tracker]} ${issue.key}`;
}

// A change through an API token names the token, so two integrations read
// apart; one through an MCP connection names the client after the Member.
function describeActor(actor: ConversationActivityEntry["actor"]) {
  return actor.kind === "api"
    ? `via API · ${actor.name}`
    : `by ${nameWithClient(actor)}`;
}
