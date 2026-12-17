import type { GetFeedbackConversationOutput } from "@/app/_domains/feedback/_services/get-feedback-conversation";

type Conversation = GetFeedbackConversationOutput;
type ConversationComment = Conversation["comments"][number];
export type ConversationActivityEntry = Conversation["activityEntries"][number];

/** One item of the conversation column: a Comment, or a run of consecutive Activity entries. */
export type ConversationTimelineItem =
  | { kind: "comment"; comment: ConversationComment }
  | { kind: "activity"; entries: ConversationActivityEntry[] };

/**
 * The conversation column, top to bottom: the Comments and the Activity
 * entries interleaved by time, an entry first when both share an instant,
 * with consecutive entries folded into one item. A Feedback recorded before
 * the Activity existed gets a creation entry built from the Feedback itself.
 */
export function buildConversationTimeline({
  feedback,
  comments,
  activityEntries,
}: Conversation): ConversationTimelineItem[] {
  const entries = activityEntries.some(
    ({ type }) => type === "feedback.created",
  )
    ? activityEntries
    : [toCreationEntry(feedback), ...activityEntries];

  const items: ConversationTimelineItem[] = [];
  let entryIndex = 0;
  let commentIndex = 0;

  while (entryIndex < entries.length || commentIndex < comments.length) {
    const entry = entries[entryIndex];
    const comment = comments[commentIndex];

    if (
      entry &&
      (!comment || entry.createdAt.getTime() <= comment.createdAt.getTime())
    ) {
      const last = items.at(-1);
      if (last?.kind === "activity") last.entries.push(entry);
      else items.push({ kind: "activity", entries: [entry] });
      entryIndex += 1;
    } else if (comment) {
      items.push({ kind: "comment", comment });
      commentIndex += 1;
    }
  }

  return items;
}

/**
 * The distinct names of the Actors of a run of entries, in order of
 * appearance. A Member acting through an MCP client is named with it, so
 * "Alex Martin" and "Alex Martin via Claude Code" read apart.
 */
export function listActivityActorNames(entries: ConversationActivityEntry[]) {
  return [...new Set(entries.map(({ actor }) => nameWithClient(actor)))];
}

/** A name followed by the MCP client it acted through, when there is one. */
export function nameWithClient({
  name,
  clientName,
}: {
  name: string;
  clientName?: string | null;
}) {
  return clientName ? `${name} via ${clientName}` : name;
}

function toCreationEntry(
  feedback: Conversation["feedback"],
): ConversationActivityEntry {
  return {
    id: "feedback-created",
    type: "feedback.created",
    data: { origin: feedback.origin },
    createdAt: feedback.createdAt,
    actor: { kind: "reviewer", name: feedback.reviewerName, clientName: null },
  };
}
