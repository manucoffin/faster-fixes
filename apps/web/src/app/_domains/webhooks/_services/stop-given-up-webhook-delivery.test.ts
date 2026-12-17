import { describe, expect, it } from "vitest";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import { inMemoryWebhookDeliveryStore } from "./_in-memory-webhook-delivery-store";
import { stopGivenUpWebhookDelivery } from "./stop-given-up-webhook-delivery";

const NOW = new Date(Date.UTC(2026, 11, 4, 12));

function setup(status: WebhookDeliveryStatus) {
  return inMemoryWebhookDeliveryStore({
    endpoints: [
      { id: "endpoint_1", url: "https://example.com/hooks", disabledAt: null },
    ],
    events: [
      {
        id: "event_1",
        publicId: "evt_abc",
        snapshots: { 1: { id: "evt_abc" } },
        feedbackId: "feedback_1",
        projectId: "project_1",
      },
    ],
    deliveries: [
      {
        id: "delivery_1",
        webhookEventId: "event_1",
        endpointId: "endpoint_1",
        status,
        isTest: false,
        nextAttemptAt:
          status === "retrying" ? new Date(NOW.getTime() + 5000) : null,
        stopReason: null,
        completedAt: null,
      },
    ],
  });
}

describe("stopGivenUpWebhookDelivery", () => {
  it.each(["pending", "retrying"] as const)(
    "fails a %s Delivery with the runner gave up reason",
    async (status) => {
      const fixture = setup(status);

      await stopGivenUpWebhookDelivery(
        { deliveryId: "delivery_1" },
        { store: fixture.store, now: () => NOW },
      );

      expect(fixture.deliveries[0]).toMatchObject({
        status: "failed",
        stopReason: "runner_gave_up",
        completedAt: NOW,
        nextAttemptAt: null,
      });
    },
  );

  it.each(["succeeded", "failed"] as const)(
    "leaves a %s Delivery as it is",
    async (status) => {
      const fixture = setup(status);

      await stopGivenUpWebhookDelivery(
        { deliveryId: "delivery_1" },
        { store: fixture.store, now: () => NOW },
      );

      expect(fixture.deliveries[0]).toMatchObject({
        status,
        stopReason: null,
        completedAt: null,
      });
    },
  );

  it("does nothing for a Delivery that is gone", async () => {
    const fixture = setup("pending");

    await stopGivenUpWebhookDelivery(
      { deliveryId: "delivery_unknown" },
      { store: fixture.store, now: () => NOW },
    );

    expect(fixture.deliveries[0]?.status).toBe("pending");
  });
});
