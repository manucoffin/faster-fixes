import { z } from "zod";
import type { WebhookEventType } from "../_types/webhook-event-type";

// The catalogue of Webhook event types (CONTEXT.md). An endpoint chooses its
// types from it explicitly: there is no "all" value, so a type added here
// later never reaches an existing endpoint (ADR-0030). The database column is
// a free-form string array, so this enum is the only runtime validator.
export const WebhookEventTypeEnum = z.enum([
  "feedback.created",
  "feedback.status_changed",
  "feedback.updated",
  "comment.created",
]);

/**
 * The types each Payload version sends. Version 1 is frozen at its two;
 * version 2 grows as each type gets its version 2 body. A version with no
 * entry sends nothing.
 */
const WEBHOOK_EVENT_TYPES_BY_PAYLOAD_VERSION: Partial<
  Record<number, readonly WebhookEventType[]>
> = {
  1: ["feedback.created", "feedback.status_changed"],
  2: [
    "feedback.created",
    "feedback.status_changed",
    "feedback.updated",
    "comment.created",
  ],
};

/**
 * The Payload version every new Webhook endpoint is written with, from the
 * dashboard and from the API. No input chooses it; existing rows keep theirs.
 */
export const NEW_WEBHOOK_ENDPOINT_PAYLOAD_VERSION = 2;

/** The types an endpoint of that Payload version may choose, in order. */
export function getPayloadVersionEventTypes(
  payloadVersion: number,
): readonly WebhookEventType[] {
  return WEBHOOK_EVENT_TYPES_BY_PAYLOAD_VERSION[payloadVersion] ?? [];
}

/** Whether an endpoint of that Payload version may receive the type. */
export function isInPayloadVersionCatalogue(
  payloadVersion: number,
  type: string,
): boolean {
  return getPayloadVersionEventTypes(payloadVersion).some(
    (catalogued) => catalogued === type,
  );
}
