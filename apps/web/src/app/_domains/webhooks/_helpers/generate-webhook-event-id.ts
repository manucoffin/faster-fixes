import { randomBytes } from "crypto";

import { WEBHOOK_EVENT_ID_PREFIX } from "./webhook-limits";

const WEBHOOK_EVENT_ID_BYTES = 16;

/** A new Webhook event public id: `evt_` and 16 random bytes, opaque and unguessable. */
export function generateWebhookEventId(): string {
  return `${WEBHOOK_EVENT_ID_PREFIX}${randomBytes(WEBHOOK_EVENT_ID_BYTES).toString("hex")}`;
}
