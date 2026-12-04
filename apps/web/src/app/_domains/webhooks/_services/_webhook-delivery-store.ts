import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";

/**
 * A Delivery as an Attempt reads it when it runs: its Webhook event with the
 * snapshot, and its endpoint as it is now. Never the Plan.
 */
export type DeliveryToAttempt = {
  id: string;
  status: WebhookDeliveryStatus;
  isTest: boolean;
  nextAttemptAt: Date | null;
  webhookEvent: {
    id: string;
    publicId: string;
    /** The snapshot every Attempt sends, null once removed. */
    payload: unknown;
    /** Null once the Feedback is deleted. */
    feedbackId: string | null;
    /** Null once the Project is deleted. */
    projectId: string | null;
  };
  endpoint: {
    id: string;
    url: string;
    disabledAt: Date | null;
    /** Every stored Signing secret, encrypted; validity is the caller's. */
    signingSecrets: {
      id: string;
      secretEncrypted: string;
      createdAt: Date;
      expiresAt: Date | null;
    }[];
  };
};

/** One Attempt as recorded, the request body excepted: it is the snapshot. */
export type NewWebhookAttempt = {
  attemptedAt: Date;
  durationMs: number;
  /** The response code, null when no response was read. */
  responseStatus: number | null;
  /** The failure reason's sentence, null when a response was read. */
  failureReason: string | null;
  /** The first 1 KB of the response body. */
  responseBody: string | null;
  /** The headers as sent. */
  requestHeaders: Record<string, string>;
  isManual: boolean;
};

/** Where a Delivery stands after an Attempt. */
export type DeliveryProgress = {
  status: WebhookDeliveryStatus;
  nextAttemptAt: Date | null;
  completedAt: Date | null;
};

/**
 * What the run one Attempt service reads and writes. Prisma in production, an
 * in-memory fake in the tests.
 */
export type WebhookDeliveryStore = {
  /** The Delivery with its Webhook event and endpoint, null when gone. */
  findDelivery(deliveryId: string): Promise<DeliveryToAttempt | null>;
  /** The automatic Attempts the Delivery made, manual ones left out. */
  countAutomaticAttempts(deliveryId: string): Promise<number>;
  /** Stores the Attempt and the Delivery's progress together, or neither. */
  recordAttempt(input: {
    deliveryId: string;
    attempt: NewWebhookAttempt;
    progress: DeliveryProgress;
  }): Promise<void>;
  /**
   * Fails the Delivery with the stop reason if it is still under way
   * (`pending` or `retrying`); leaves a finished one as it is.
   */
  failDelivery(input: {
    deliveryId: string;
    stopReason: WebhookDeliveryStopReason;
    completedAt: Date;
  }): Promise<void>;
  /** Removes the Webhook event's snapshot; the row keeps its id, type and time. */
  clearWebhookEventPayload(webhookEventId: string): Promise<void>;
};
