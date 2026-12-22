import { inngest } from "@/server/inngest";
import { buildEvent, emailCeilingReachedEvent } from "@/server/inngest/events";

/**
 * Hands the Email ceiling notice to a background function. Safe to call as
 * often as a sender likes: the function asks the ceiling again and sends once
 * per Organization and period.
 */
export async function announceEmailCeilingReached(
  organizationId: string,
): Promise<void> {
  await inngest.send(buildEvent(emailCeilingReachedEvent, { organizationId }));
}
