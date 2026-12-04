import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";

/** The Webhook events a deletion is about: some Feedback, or a whole Project. */
export type WebhookEventsAbout =
  | { feedbackIds: string[] }
  | { projectId: string };

/**
 * What the snapshot end-of-life service reads and writes. Prisma in
 * production, an in-memory fake in the tests.
 */
export type WebhookSnapshotStore = {
  /** Removes the snapshot of every Webhook event about them; the rows stay. */
  clearWebhookEventPayloads(about: WebhookEventsAbout): Promise<void>;
  /**
   * Fails every Delivery of those Webhook events still under way (`pending`
   * or `retrying`) with the stop reason; a finished one keeps its outcome.
   */
  failDeliveriesUnderWay(input: {
    about: WebhookEventsAbout;
    stopReason: WebhookDeliveryStopReason;
    completedAt: Date;
  }): Promise<void>;
};
