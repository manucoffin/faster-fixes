import type { ActorOf } from "@/app/_domains/feedback";
import {
  type ApiV2Actor,
  toActorClient,
} from "@/server/api-v2/routes/comment-schema";

/** The Actor columns of an Activity entry, as stored. */
export type ActivityActorColumns = {
  actorKind: string;
  actorUserId: string | null;
  actorReviewerId: string | null;
  actorTokenId: string | null;
  actorTracker: string | null;
  /** The display name copied when the change was made. */
  actorName: string;
  /** The MCP client a `user` Actor acted through, `null` from the dashboard. */
  actorClientName: string | null;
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
      return {
        type: "user",
        user: { id: columns.actorUserId, name },
        client: toActorClient(columns.actorClientName),
      };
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

/** The Actor of a Status change as the internal event carries it. */
export type NamedStatusChangeActor = ActorOf<"user" | "api" | "tracker"> & {
  /** The display name at the change. */
  name: string;
};

/** The v2 `Actor` of a Status change, from the internal event's Actor. */
export function toStatusChangeWebhookActor(
  actor: NamedStatusChangeActor,
): ApiV2Actor {
  switch (actor.kind) {
    case "user":
      return {
        type: "user",
        user: { id: actor.userId, name: actor.name },
        client: toActorClient(actor.clientName),
      };
    case "api":
      return {
        type: "api",
        token: { id: actor.apiTokenId, name: actor.name },
      };
    case "tracker":
      return { type: "tracker", tracker: actor.tracker };
  }
}

/** The Actor of a `feedback.updated` as the internal event carries it. */
export type NamedFeedbackUpdateActor = ActorOf<"user" | "api" | "reviewer"> & {
  /** The display name at the change. */
  name: string;
};

/** The v2 `Actor` of a `feedback.updated`, from the internal event's Actor. */
export function toFeedbackUpdateWebhookActor(
  actor: NamedFeedbackUpdateActor,
): ApiV2Actor {
  return actor.kind === "reviewer"
    ? {
        type: "reviewer",
        reviewer: { id: actor.reviewerId, name: actor.name },
      }
    : toStatusChangeWebhookActor(actor);
}
