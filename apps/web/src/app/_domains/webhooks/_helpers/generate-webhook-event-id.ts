import { randomBytes } from "crypto";

import {
  WEBHOOK_EVENT_ID_PREFIX,
  WEBHOOK_TEST_EVENT_ID_PREFIX,
} from "./webhook-limits";

const WEBHOOK_EVENT_ID_BYTES = 16;

/**
 * A new Webhook event public id: `evt_`, or `evt_test_` for a test event, and
 * 16 random bytes, opaque and unguessable.
 */
export function generateWebhookEventId({
  isTest = false,
}: { isTest?: boolean } = {}): string {
  const prefix = isTest
    ? WEBHOOK_TEST_EVENT_ID_PREFIX
    : WEBHOOK_EVENT_ID_PREFIX;
  return `${prefix}${randomBytes(WEBHOOK_EVENT_ID_BYTES).toString("hex")}`;
}
