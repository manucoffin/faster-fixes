import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";

/** One Delivery as a row of the endpoint's log shows it. */
export type WebhookDeliveryLogItem = {
  id: string;
  status: WebhookDeliveryStatus;
  isTest: boolean;
  /** The Webhook event type, as stored. */
  eventType: string;
  createdAt: Date;
  /** Automatic and manual Attempts together. */
  attemptCount: number;
  /** The most recent Attempt, null when the Delivery has none yet. */
  lastAttempt: {
    responseStatus: number | null;
    durationMs: number | null;
  } | null;
};

/**
 * What the Delivery log reads. Prisma in production, the in-memory Webhook
 * delivery store in the tests.
 */
export type WebhookDeliveryLogStore = {
  /**
   * The endpoint's Deliveries, newest first by creation time, at most `limit`
   * of them, starting after the Delivery `cursor` when given.
   */
  listDeliveries(input: {
    endpointId: string;
    cursor: string | null;
    limit: number;
  }): Promise<WebhookDeliveryLogItem[]>;
};
