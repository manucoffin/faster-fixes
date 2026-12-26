import type { Prisma } from "@workspace/db/types";
import { describe, expect, it, vi } from "vitest";
import { prismaWebhookSnapshotStore } from "./_prisma-webhook-snapshot-store";

function setup() {
  const db = {
    webhookDelivery: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    webhookEvent: {
      deleteMany: vi.fn().mockResolvedValue({ count: 2 }),
      count: vi.fn().mockResolvedValue(3),
    },
    webhookEventSnapshot: { deleteMany: vi.fn() },
  };
  const store = prismaWebhookSnapshotStore(
    db as unknown as Prisma.TransactionClient,
  );
  return { db, store };
}

// The rows each step of the purge selects; `purge-webhook-deliveries.test.ts`
// covers their order and the cutoff on an in-memory store.
describe("prismaWebhookSnapshotStore", () => {
  it("deletes the Deliveries created strictly before the cutoff, test ones included", async () => {
    const { db, store } = setup();
    const cutoff = new Date(Date.UTC(2026, 10, 4));

    await expect(store.deleteDeliveriesCreatedBefore(cutoff)).resolves.toBe(1);
    expect(db.webhookDelivery.deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: cutoff } },
    });
  });

  it("deletes only the Webhook events left with no Delivery", async () => {
    const { db, store } = setup();

    await expect(store.deleteWebhookEventsWithoutDelivery()).resolves.toBe(2);
    expect(db.webhookEvent.deleteMany).toHaveBeenCalledWith({
      where: { deliveries: { none: {} } },
    });
  });

  it("clears the snapshots of real events with no Feedback or no Project, sparing test events", async () => {
    const { db, store } = setup();

    await expect(store.clearOrphanedWebhookEventPayloads()).resolves.toBe(3);
    expect(db.webhookEventSnapshot.deleteMany).toHaveBeenCalledWith({
      where: {
        webhookEvent: {
          NOT: { publicId: { startsWith: "evt_test_" } },
          OR: [{ feedbackId: null }, { projectId: null }],
        },
      },
    });
  });
});
