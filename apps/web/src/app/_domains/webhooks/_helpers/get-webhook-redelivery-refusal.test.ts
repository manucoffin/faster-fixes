import { describe, expect, it } from "vitest";
import { getWebhookRedeliveryRefusal } from "./get-webhook-redelivery-refusal";

const redeliverable = {
  status: "failed" as const,
  isTest: false,
  isPayloadDeleted: false,
  isEndpointDisabled: false,
};

describe("getWebhookRedeliveryRefusal", () => {
  it.each(["retrying", "succeeded", "failed"] as const)(
    "allows a %s Delivery",
    (status) => {
      expect(
        getWebhookRedeliveryRefusal({ ...redeliverable, status }),
      ).toBeNull();
    },
  );

  it("refuses a pending Delivery", () => {
    expect(
      getWebhookRedeliveryRefusal({ ...redeliverable, status: "pending" }),
    ).toBe("deliveryPending");
  });

  it("refuses a test Delivery", () => {
    expect(
      getWebhookRedeliveryRefusal({ ...redeliverable, isTest: true }),
    ).toBe("testDelivery");
  });

  it("refuses a Delivery whose payload was deleted", () => {
    expect(
      getWebhookRedeliveryRefusal({ ...redeliverable, isPayloadDeleted: true }),
    ).toBe("payloadDeleted");
  });

  it("refuses while the endpoint is Disabled", () => {
    expect(
      getWebhookRedeliveryRefusal({
        ...redeliverable,
        isEndpointDisabled: true,
      }),
    ).toBe("endpointDisabled");
  });

  it("reports a deleted payload before the endpoint being Disabled", () => {
    expect(
      getWebhookRedeliveryRefusal({
        ...redeliverable,
        isPayloadDeleted: true,
        isEndpointDisabled: true,
      }),
    ).toBe("payloadDeleted");
  });
});
