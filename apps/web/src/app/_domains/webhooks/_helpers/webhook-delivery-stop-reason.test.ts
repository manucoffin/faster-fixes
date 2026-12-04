import { describe, expect, it } from "vitest";

import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";
import { WebhookDeliveryStopReasonEnum } from "./webhook-delivery-stop-reason";

describe("WebhookDeliveryStopReasonEnum", () => {
  it("is the closed list of stop reasons", () => {
    const reasons: WebhookDeliveryStopReason[] = [
      "endpoint_disabled",
      "payload_deleted",
      "runner_gave_up",
    ];

    expect(WebhookDeliveryStopReasonEnum.options).toEqual(reasons);
    expect(
      WebhookDeliveryStopReasonEnum.safeParse("attempts_exhausted").success,
    ).toBe(false);
  });
});
