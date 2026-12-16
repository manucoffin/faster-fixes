import type { ApiV2Actor } from "@/server/api-v2/routes/comment-schema";

/** The Actor columns of an Activity entry, as stored. */
export type ActivityActorColumns = {
  actorKind: string;
  actorUserId: string | null;
  actorReviewerId: string | null;
  actorTokenId: string | null;
  actorTracker: string | null;
  /** The display name copied when the change was made. */
  actorName: string;
};

const TRACKERS = ["github", "linear", "jira", "trello"] as const;

type Tracker = (typeof TRACKERS)[number];

function isTracker(value: string | null): value is Tracker {
  return TRACKERS.some((tracker) => tracker === value);
}

/**
 * The v2 `Actor` of a Webhook event, from the Actor columns of the Activity
 * entry that recorded the change, so it carries the name of that time. An
 * id is `null` once its record is gone. `null` for a kind it does not know.
 */
export function toWebhookActor(
  columns: ActivityActorColumns,
): ApiV2Actor | null {
  const name = columns.actorName;
  switch (columns.actorKind) {
    case "user":
      return { type: "user", user: { id: columns.actorUserId, name } };
    case "reviewer":
      return {
        type: "reviewer",
        reviewer: { id: columns.actorReviewerId, name },
      };
    case "api":
      return { type: "api", token: { id: columns.actorTokenId, name } };
    case "tracker":
      return isTracker(columns.actorTracker)
        ? { type: "tracker", tracker: columns.actorTracker }
        : null;
    case "system":
      return { type: "system" };
    default:
      return null;
  }
}
