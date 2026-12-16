import type {
  ApiV2Actor,
  ApiV2Comment,
} from "@/server/api-v2/routes/comment-schema";
import type { ApiV2Feedback } from "@/server/api-v2/routes/feedback-schema";
import type { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import type { WebhookEventType } from "../_types/webhook-event-type";

/**
 * A Feedback as publication reads it: what the payload builder takes, plus the
 * Screenshot to sign, `null` when it has none.
 */
export type PublishableFeedback = Parameters<
  typeof buildWebhookEventPayload
>[0]["feedback"] & {
  /** Where the Feedback came from: one created through the API skips version 1. */
  origin: string;
  screenshot: { key: string } | null;
};

/** What matching needs of a Webhook endpoint. Never its health fields. */
export type PublishableWebhookEndpoint = {
  id: string;
  /** As stored: a type outside the catalogue simply never matches. */
  eventTypes: string[];
  coversAllProjects: boolean;
  /** The chosen list, ignored when it covers every Project. */
  projectIds: string[];
  disabledAt: Date | null;
  /** The shape of the body it receives. */
  payloadVersion: number;
};

/** The request body every Attempt to an endpoint of that Payload version sends. */
export type WebhookEventSnapshot = { payloadVersion: number; payload: unknown };

/** A Webhook event as stored with its snapshots and its Deliveries. */
export type NewWebhookEvent = {
  publicId: string;
  type: WebhookEventType;
  organizationId: string;
  projectId: string;
  feedbackId: string;
  occurredAt: Date;
  createdAt: Date;
  /** One reduced payload per Payload version a matching endpoint needs. */
  snapshots: WebhookEventSnapshot[];
  /** One `pending` Delivery each. */
  endpointIds: string[];
};

/** A Delivery just created, with the endpoint it goes to. */
export type PublishedDelivery = { deliveryId: string; endpointId: string };

/**
 * What the publication service reads and writes. Prisma in production, an
 * in-memory fake in the tests.
 */
export type WebhookEventStore = {
  /** The Feedback with its Project, Video and transcript, null when gone. */
  findFeedback(feedbackId: string): Promise<PublishableFeedback | null>;
  /**
   * The Feedback as API v2 returns it, with the Screenshot link the
   * publication signed and `dashboard_url` on `baseUrl`; null when gone.
   */
  readApiFeedback(input: {
    feedbackId: string;
    screenshotUrl: string | null;
    baseUrl: string;
  }): Promise<ApiV2Feedback | null>;
  /**
   * The Comment as API v2 returns it, its Attachments unsigned, with its
   * author as the Actor of its posting under the name of that time; null when
   * gone.
   */
  readApiComment(input: {
    commentId: string;
    organizationId: string;
  }): Promise<{ comment: ApiV2Comment; actor: ApiV2Actor } | null>;
  /**
   * Who created the Feedback, from its creation's Activity entry with the
   * name of that time; null without one.
   */
  findCreationActor(feedbackId: string): Promise<ApiV2Actor | null>;
  /** Whether a Webhook event of the type already exists for the Feedback. */
  hasWebhookEvent(input: {
    feedbackId: string;
    type: WebhookEventType;
  }): Promise<boolean>;
  /** Every endpoint of the Organization, Disabled ones included. */
  listEndpoints(organizationId: string): Promise<PublishableWebhookEndpoint[]>;
  /**
   * Stores the Webhook event, its snapshots and its Deliveries together, or none of them,
   * and returns each Delivery with its endpoint id.
   */
  createWebhookEvent(event: NewWebhookEvent): Promise<PublishedDelivery[]>;
};
