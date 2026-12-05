import { WEBHOOK_TEST_EVENT_ID_PREFIX } from "./webhook-limits";

/**
 * Whether a Webhook event no longer has anything to send: its snapshot is
 * gone, or it is a real event whose Feedback or Project was deleted, which
 * the schema reports by nulling the reference without clearing the snapshot.
 * A test event, told by its `evt_test_` id, is about no Feedback.
 */
export function isWebhookEventPayloadDeleted({
  publicId,
  payload,
  feedbackId,
  projectId,
}: {
  publicId: string;
  payload: unknown;
  feedbackId: string | null;
  projectId: string | null;
}): boolean {
  if (payload === null) return true;
  if (publicId.startsWith(WEBHOOK_TEST_EVENT_ID_PREFIX)) return false;
  return feedbackId === null || projectId === null;
}
