import { getPublishedFeedback } from "@/app/_domains/feedback/_services/get-published-feedback";

import { serializeFeedback } from "./routes/feedback-schema";

type GetPublishedApiFeedbackInput = {
  feedbackId: string;
  /** Signed once by the publication, for every Payload version it builds. */
  screenshotUrl: string | null;
  /** The instance URL of `dashboard_url`. */
  baseUrl: string;
};

/**
 * One Feedback in the v2 `Feedback` shape, for a Webhook event of Payload
 * version 2: the API's own read and serializer, so the resource and the
 * payload cannot drift. No Feedback link, since no token reads it. `null`
 * when the Feedback is gone.
 */
export async function getPublishedApiFeedback({
  feedbackId,
  screenshotUrl,
  baseUrl,
}: GetPublishedApiFeedbackInput) {
  const read = await getPublishedFeedback({ feedbackId, screenshotUrl });
  if (!read) return null;
  return serializeFeedback(read, { withFeedbackLink: false, baseUrl });
}
