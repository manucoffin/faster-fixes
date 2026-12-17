import type { Actor, ActorOf } from "../_types/actor";
import type {
  ActivityEntryDataByType,
  ActivityEntryType,
} from "../_types/activity-entry";

type Tracker = ActorOf<"tracker">["tracker"];

const TRACKER_NAMES: Record<Tracker, string> = {
  github: "GitHub",
  linear: "Linear",
  jira: "Jira",
  trello: "Trello",
};

/** The name a Tracker or Faster Fixes itself is shown under as an Actor. */
export function readFixedActorName(actor: ActorOf<"tracker" | "system">) {
  return actor.kind === "tracker"
    ? TRACKER_NAMES[actor.tracker]
    : "Faster Fixes";
}

/**
 * The Actor columns of an Activity entry: its kind, the link to its record,
 * and `name`, the copy of the display name taken at writing.
 */
export function toActivityActorColumns(actor: Actor, name: string) {
  return {
    actorKind: actor.kind,
    actorUserId: actor.kind === "user" ? actor.userId : null,
    actorReviewerId: actor.kind === "reviewer" ? actor.reviewerId : null,
    actorTokenId: actor.kind === "api" ? actor.apiTokenId : null,
    actorTracker: actor.kind === "tracker" ? actor.tracker : null,
    actorName: name,
    actorClientName: readClientName(actor),
  };
}

/** The row of one Activity entry, without its Feedback. */
export function toActivityEntryRow<T extends ActivityEntryType>(
  type: T,
  data: ActivityEntryDataByType[T],
  actor: Actor,
  actorName: string,
) {
  return { type, data, ...toActivityActorColumns(actor, actorName) };
}

/** The MCP client a `user` Actor acted through, `null` otherwise. */
export function readClientName(actor: Actor) {
  return actor.kind === "user" ? (actor.clientName ?? null) : null;
}
