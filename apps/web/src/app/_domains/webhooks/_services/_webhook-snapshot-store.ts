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
  /** Removes every snapshot of every Webhook event about them; the rows stay. */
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
  /**
   * Deletes the Deliveries created before the cutoff, test ones included, with
   * their Attempts. Returns how many went.
   */
  deleteDeliveriesCreatedBefore(cutoff: Date): Promise<number>;
  /** Deletes every Webhook event left with no Delivery. Returns how many went. */
  deleteWebhookEventsWithoutDelivery(): Promise<number>;
  /**
   * Clears the snapshots still left on a real Webhook event whose Feedback or
   * Project reference is gone; a test event, told by its `evt_test_` id, keeps
   * its own. Returns how many Webhook events were cleared.
   */
  clearOrphanedWebhookEventPayloads(): Promise<number>;
};
