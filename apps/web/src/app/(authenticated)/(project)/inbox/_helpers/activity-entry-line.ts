import { getFeedbackStatusLabel } from "@/app/_domains/feedback/_helpers/feedback-status-label";

import {
  type ConversationActivityEntry,
  listActivityActorNames,
} from "./conversation-timeline";

const CREATION_BY_ORIGIN = {
  widget: "Sent from the Widget",
  video: "Left on the Video",
  import: "Imported",
} as const;

const COMMENT_KIND_BY_VISIBILITY = {
  internal: "Internal note",
  reviewer: "Reply",
} as const;

/** The system line of one Activity entry, naming its Actor. */
export function describeActivityEntry(entry: ConversationActivityEntry) {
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
        : `${kind} by ${author.name} deleted`;
    }
    case "feedback.reply_not_needed":
      return "Marked as no reply needed";
  }
}

// A change through an API token names the token, so two integrations read apart.
function describeActor(actor: ConversationActivityEntry["actor"]) {
  return actor.kind === "api" ? `via API · ${actor.name}` : `by ${actor.name}`;
}
