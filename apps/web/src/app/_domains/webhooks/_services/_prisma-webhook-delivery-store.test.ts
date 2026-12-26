import { describe, expect, it, vi } from "vitest";
import { prismaWebhookDeliveryStore } from "./_prisma-webhook-delivery-store";

describe("prismaWebhookDeliveryStore", () => {
  it("fails only a Delivery still under way, so a finished one keeps its outcome", async () => {
    const updateMany = vi.fn();
    const completedAt = new Date(Date.UTC(2026, 11, 4, 12));
    const store = prismaWebhookDeliveryStore({
      webhookDelivery: { updateMany },
    } as unknown as Parameters<typeof prismaWebhookDeliveryStore>[0]);

    await store.failDelivery({
      deliveryId: "delivery_1",
      stopReason: "runner_gave_up",
      completedAt,
    });

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "delivery_1", status: { in: ["pending", "retrying"] } },
      data: {
        status: "failed",
        stopReason: "runner_gave_up",
        completedAt,
        nextAttemptAt: null,
      },
    });
  });
});
