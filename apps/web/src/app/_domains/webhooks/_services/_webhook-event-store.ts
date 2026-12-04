import type { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import type { WebhookEventType } from "../_types/webhook-event-type";

/**
 * A Feedback as publication reads it: what the payload builder takes, plus the
 * Screenshot to sign, `null` when it has none.
 */
export type PublishableFeedback = Parameters<
  typeof buildWebhookEventPayload
>[0]["feedback"] & { screenshot: { key: string } | null };

/** What matching needs of a Webhook endpoint. Never its health fields. */
export type PublishableWebhookEndpoint = {
  id: string;
  /** As stored: a type outside the catalogue simply never matches. */
  eventTypes: string[];
  coversAllProjects: boolean;
  /** The chosen list, ignored when it covers every Project. */
  projectIds: string[];
  disabledAt: Date | null;
};

/** A Webhook event as stored with its snapshot and its Deliveries. */
export type NewWebhookEvent = {
  publicId: string;
  type: WebhookEventType;
  organizationId: string;
  projectId: string;
  feedbackId: string;
  occurredAt: Date;
  createdAt: Date;
  /** The reduced payload, sent as is by every Attempt. */
  payload: unknown;
  /** One `pending` Delivery each. */
  endpointIds: string[];
};

/**
 * What the publication service reads and writes. Prisma in production, an
 * in-memory fake in the tests.
 */
export type WebhookEventStore = {
  /** The Feedback with its Project, Video and transcript, null when gone. */
  findFeedback(feedbackId: string): Promise<PublishableFeedback | null>;
  /** Whether a Webhook event of the type already exists for the Feedback. */
  hasWebhookEvent(input: {
    feedbackId: string;
    type: WebhookEventType;
  }): Promise<boolean>;
  /** Every endpoint of the Organization, Disabled ones included. */
  listEndpoints(organizationId: string): Promise<PublishableWebhookEndpoint[]>;
  /**
   * Stores the Webhook event and its Deliveries together, or none of them,
   * and returns the ids of the Deliveries.
   */
  createWebhookEvent(event: NewWebhookEvent): Promise<string[]>;
};
