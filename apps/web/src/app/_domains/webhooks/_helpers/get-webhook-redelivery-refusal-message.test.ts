import { describe, expect, it } from "vitest";
import type { WebhookRedeliveryRefusal } from "../_types/webhook-redelivery-refusal";
import { getWebhookRedeliveryRefusalMessage } from "./get-webhook-redelivery-refusal-message";

const REASONS: WebhookRedeliveryRefusal[] = [
  "deliveryPending",
  "testDelivery",
  "payloadDeleted",
  "endpointDisabled",
];

describe("getWebhookRedeliveryRefusalMessage", () => {
  it.each(REASONS)("gives %s one sentence ending with a period", (reason) => {
    const message = getWebhookRedeliveryRefusalMessage(reason);
    expect(message).toMatch(/\.$/);
    expect(message).not.toMatch(/[!—]/);
  });

  it("gives each reason its own sentence", () => {
    const messages = REASONS.map(getWebhookRedeliveryRefusalMessage);
    expect(new Set(messages).size).toBe(REASONS.length);
  });
});
