import { describe, expect, it } from "vitest";

import { getWebhookAttemptFailureReasonMessage } from "./get-webhook-attempt-failure-reason-message";
import { WebhookAttemptFailureReasonEnum } from "./webhook-attempt-failure-reason";

describe("getWebhookAttemptFailureReasonMessage", () => {
  it("states the blocked destination in the fixed sentence", () => {
    expect(getWebhookAttemptFailureReasonMessage("blockedDestination")).toBe(
      "Blocked: the URL resolved to a private or reserved address.",
    );
  });

  it.each(WebhookAttemptFailureReasonEnum.options)(
    "maps %s to a sentence ending with a period and naming no address",
    (reason) => {
      const message = getWebhookAttemptFailureReasonMessage(reason);
      expect(message).toMatch(/\.$/);
      expect(message).not.toMatch(/\d+\.\d+\.\d+\.\d+|::/);
    },
  );

  it("gives each reason its own sentence", () => {
    const messages = WebhookAttemptFailureReasonEnum.options.map(
      getWebhookAttemptFailureReasonMessage,
    );
    expect(new Set(messages).size).toBe(messages.length);
  });
});
