import { describe, expect, it } from "vitest";
import { WEBHOOK_DELIVERY_RETENTION_MS } from "../_helpers/webhook-limits";
import { inMemoryWebhookSnapshotStore } from "./_in-memory-webhook-snapshot-store";
import { purgeWebhookDeliveries } from "./purge-webhook-deliveries";

const NOW = new Date(Date.UTC(2026, 11, 4, 3, 30));
const CUTOFF = new Date(NOW.getTime() - WEBHOOK_DELIVERY_RETENTION_MS);
const EXPIRED = new Date(CUTOFF.getTime() - 1);
const YOUNG = new Date(CUTOFF.getTime() + 1);
const PAYLOAD = { id: "evt_abc", type: "feedback.created", data: {} };

function event(id: string, feedbackId: string | null = `feedback_${id}`) {
  return {
    id,
    publicId: `evt_${id}`,
    snapshots: { 1: PAYLOAD },
    feedbackId,
    projectId: "project_1",
  };
}

function delivery(id: string, webhookEventId: string, createdAt: Date) {
  return {
    id,
    webhookEventId,
    createdAt,
    status: "succeeded" as const,
    nextAttemptAt: null,
    stopReason: null,
    completedAt: createdAt,
  };
}

function ids<T extends { id: string }>(rows: T[]) {
  return rows.map(({ id }) => id);
}

describe("purgeWebhookDeliveries", () => {
  it("deletes the Deliveries older than 30 days with their Attempts and keeps the younger ones", async () => {
    const fixture = inMemoryWebhookSnapshotStore({
      events: [event("event_1"), event("event_2")],
      deliveries: [
        delivery("expired", "event_1", EXPIRED),
        delivery("at_cutoff", "event_1", CUTOFF),
        delivery("young", "event_2", YOUNG),
      ],
      attempts: [
        { id: "attempt_expired", deliveryId: "expired" },
        { id: "attempt_at_cutoff", deliveryId: "at_cutoff" },
        { id: "attempt_young", deliveryId: "young" },
      ],
    });

    await purgeWebhookDeliveries({ store: fixture.store, now: () => NOW });

    expect(ids(fixture.deliveries)).toEqual(["at_cutoff", "young"]);
    expect(ids(fixture.attempts)).toEqual([
      "attempt_at_cutoff",
      "attempt_young",
    ]);
  });

  it("reports what it deleted and cleared", async () => {
    const fixture = inMemoryWebhookSnapshotStore({
      events: [event("expired"), event("orphaned", null)],
      deliveries: [
        delivery("expired", "expired", EXPIRED),
        delivery("young", "orphaned", YOUNG),
      ],
    });

    await expect(
      purgeWebhookDeliveries({ store: fixture.store, now: () => NOW }),
    ).resolves.toEqual({
      deletedDeliveries: 1,
      deletedWebhookEvents: 1,
      clearedPayloads: 1,
    });
  });
});
