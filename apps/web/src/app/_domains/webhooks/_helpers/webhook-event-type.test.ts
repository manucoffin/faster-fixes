import { describe, expect, it } from "vitest";

import { WebhookEventTypeEnum } from "./webhook-event-type";

describe("WebhookEventTypeEnum", () => {
  it("holds the two Webhook event types of the catalogue", () => {
    expect(WebhookEventTypeEnum.options).toEqual([
      "feedback.created",
      "feedback.status_changed",
    ]);
  });

  it.each(["all", "*", "feedback.updated", "feedback/created"])(
    "refuses %s, which is not in the catalogue",
    (type) => {
      expect(WebhookEventTypeEnum.safeParse(type).success).toBe(false);
    },
  );
});
