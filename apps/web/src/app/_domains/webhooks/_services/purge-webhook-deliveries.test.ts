import { describe, expect, it } from "vitest";
import { WEBHOOK_DELIVERY_RETENTION_MS } from "../_helpers/webhook-limits";
import { inMemoryWebhookSnapshotStore } from "./_in-memory-webhook-snapshot-store";
import { purgeWebhookDeliveries } from "./purge-webhook-deliveries";

const NOW = new Date(Date.UTC(2026, 11, 4, 3, 30));
const CUTOFF = new Date(NOW.getTime() - WEBHOOK_DELIVERY_RETENTION_MS);
const EXPIRED = new Date(CUTOFF.getTime() - 1);
const YOUNG = new Date(CUTOFF.getTime() + 1);
const PAYLOAD = { id: "evt_abc", type: "feedback.created", data: {} };

function event(
  id: string,
  {
    publicId = `evt_${id}`,
    feedbackId = `feedback_${id}`,
    projectId = "project_1",
  }: Partial<{
    publicId: string;
    feedbackId: string | null;
    projectId: string | null;
  }> = {},
) {
  return { id, publicId, snapshots: { 1: PAYLOAD }, feedbackId, projectId };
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

const testEvent = { publicId: "evt_test_1", feedbackId: null, projectId: null };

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

  it("deletes test Deliveries on the same rule", async () => {
    const fixture = inMemoryWebhookSnapshotStore({
      events: [
        event("test_old", { ...testEvent, publicId: "evt_test_old" }),
        event("test_young", { ...testEvent, publicId: "evt_test_young" }),
      ],
      deliveries: [
        delivery("test_old", "test_old", EXPIRED),
        delivery("test_young", "test_young", YOUNG),
      ],
    });

    await purgeWebhookDeliveries({ store: fixture.store, now: () => NOW });

    expect(ids(fixture.deliveries)).toEqual(["test_young"]);
    expect(ids(fixture.events)).toEqual(["test_young"]);
  });

  it("deletes a Webhook event left with no Delivery and keeps one with a remaining Delivery", async () => {
    const fixture = inMemoryWebhookSnapshotStore({
      events: [
        event("all_expired"),
        event("partly_expired"),
        event("never_delivered"),
      ],
      deliveries: [
        delivery("expired_1", "all_expired", EXPIRED),
        delivery("expired_2", "partly_expired", EXPIRED),
        delivery("young", "partly_expired", YOUNG),
      ],
    });

    await purgeWebhookDeliveries({ store: fixture.store, now: () => NOW });

    expect(ids(fixture.events)).toEqual(["partly_expired"]);
  });

  it("clears the snapshot left on a real Webhook event with no Feedback or no Project", async () => {
    const fixture = inMemoryWebhookSnapshotStore({
      events: [
        event("no_feedback", { feedbackId: null }),
        event("no_project", { projectId: null }),
        event("intact"),
      ],
      deliveries: [
        delivery("delivery_1", "no_feedback", YOUNG),
        delivery("delivery_2", "no_project", YOUNG),
        delivery("delivery_3", "intact", YOUNG),
      ],
    });

    await purgeWebhookDeliveries({ store: fixture.store, now: () => NOW });

    expect(
      fixture.events.map(({ id, snapshots }) => [id, snapshots[1] ?? null]),
    ).toEqual([
      ["no_feedback", null],
      ["no_project", null],
      ["intact", PAYLOAD],
    ]);
  });

  it("leaves the snapshot of a test Webhook event, which has no Feedback", async () => {
    const fixture = inMemoryWebhookSnapshotStore({
      events: [event("test", testEvent)],
      deliveries: [delivery("test", "test", YOUNG)],
    });

    await purgeWebhookDeliveries({ store: fixture.store, now: () => NOW });

    expect(fixture.events[0]?.snapshots).toEqual({ 1: PAYLOAD });
  });

  it("reports what it deleted and cleared", async () => {
    const fixture = inMemoryWebhookSnapshotStore({
      events: [event("expired"), event("orphaned", { feedbackId: null })],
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
