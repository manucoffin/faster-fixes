import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";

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

/** One Delivery as a page of API v2 lists it. */
export type WebhookDeliveryPageItem = {
  id: string;
  status: WebhookDeliveryStatus;
  isTest: boolean;
  webhookEvent: { publicId: string; type: string };
  /** Automatic and manual Attempts together. */
  attemptCount: number;
  stopReason: WebhookDeliveryStopReason | null;
  nextAttemptAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
};

/** Where a page of Deliveries starts after: a creation time, ties broken by id. */
export type WebhookDeliveryPagePosition = { value: Date; id: string };

/** One Attempt as the open Delivery shows it. */
export type WebhookDeliveryLogAttempt = {
  id: string;
  attemptedAt: Date;
  durationMs: number | null;
  /** The response code, null when no response was read. */
  responseStatus: number | null;
  /** The failure reason's sentence, as stored, null when a response was read. */
  failureReason: string | null;
  /** The first 1 KB of the response body. */
  responseBody: string | null;
  /** The headers as sent. */
  requestHeaders: Record<string, string>;
  isManual: boolean;
};

/** One Delivery as it opens in the log, with its Webhook event and Attempts. */
export type WebhookDeliveryLogDetail = {
  id: string;
  status: WebhookDeliveryStatus;
  isTest: boolean;
  createdAt: Date;
  completedAt: Date | null;
  nextAttemptAt: Date | null;
  stopReason: WebhookDeliveryStopReason | null;
  webhookEvent: {
    publicId: string;
    type: string;
    /**
     * The snapshot of the endpoint's Payload version, which every Attempt
     * sends, null once removed or never built.
     */
    payload: unknown;
    /** Null once the Feedback is deleted. */
    feedbackId: string | null;
    /** Null once the Project is deleted. */
    projectId: string | null;
  };
  /** Every Attempt, oldest first. */
  attempts: WebhookDeliveryLogAttempt[];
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
  /**
   * The endpoint's Deliveries by creation time in `direction`, ties broken by
   * id, among `statuses` when given, at most `take` of them, starting after
   * `after` when given. A keyset, so a purged Delivery never breaks a cursor.
   */
  listDeliveryPage(input: {
    endpointId: string;
    statuses: WebhookDeliveryStatus[] | null;
    direction: "asc" | "desc";
    after: WebhookDeliveryPagePosition | null;
    take: number;
  }): Promise<WebhookDeliveryPageItem[]>;
  /** One Delivery of the endpoint, null when it does not exist or is another endpoint's. */
  findDelivery(input: {
    endpointId: string;
    deliveryId: string;
  }): Promise<WebhookDeliveryLogDetail | null>;
};
