import type { ActorOf } from "@/app/_domains/feedback";

/** Who created an Issue: the Member who asked for it, or Faster Fixes on its own. */
export type IssueLinkActor = ActorOf<"user" | "system">;

/** The Actor of an Issue creation, from the User the request event names. */
export function toIssueLinkActor(userId: string | undefined): IssueLinkActor {
  return userId ? { kind: "user", userId } : { kind: "system" };
}
