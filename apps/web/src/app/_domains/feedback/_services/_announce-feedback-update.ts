import { inngest } from "@/server/inngest";
import { buildEvent, feedbackUpdatedEvent } from "@/server/inngest/events";

/** What a write changed on a Feedback, for `feedback.updated`. */
export type FeedbackUpdate = Parameters<
  typeof buildEvent<typeof feedbackUpdatedEvent>
>[1];

/** Sends the internal event a `feedback.updated` is published from. */
export function announceFeedbackUpdate(data: FeedbackUpdate) {
  return inngest.send(buildEvent(feedbackUpdatedEvent, data));
}
