import { describe, expect, it } from "vitest";

import { WebhookDeliveryStatusEnum } from "./webhook-delivery-status";

describe("WebhookDeliveryStatusEnum", () => {
  it("is the closed list of Delivery statuses", () => {
    expect(WebhookDeliveryStatusEnum.options).toEqual([
      "pending",
      "retrying",
      "succeeded",
      "failed",
    ]);
    expect(WebhookDeliveryStatusEnum.safeParse("cancelled").success).toBe(
      false,
    );
  });
});
