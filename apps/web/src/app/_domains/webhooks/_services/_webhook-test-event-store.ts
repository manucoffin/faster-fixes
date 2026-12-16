import type { WebhookEventType } from "../_types/webhook-event-type";

/**
 * A test Webhook event as stored: about no Feedback and no Project, with the
 * endpoint's Organization and one test Delivery to that endpoint.
 */
export type NewTestWebhookEvent = {
  publicId: string;
  type: WebhookEventType;
  organizationId: string;
  occurredAt: Date;
  createdAt: Date;
  /** The builder's output for the fictitious Feedback. */
  payload: unknown;
  /** The endpoint's, under which the payload is stored. */
  payloadVersion: number;
  endpointId: string;
};

/**
 * What the test event service writes. Prisma in production, an in-memory fake
 * in the tests.
 */
export type WebhookTestEventStore = {
  /**
   * Stores the test Webhook event and its `pending` test Delivery together,
   * or neither, and returns the Delivery id.
   */
  createTestDelivery(
    event: NewTestWebhookEvent,
  ): Promise<{ deliveryId: string }>;
};
