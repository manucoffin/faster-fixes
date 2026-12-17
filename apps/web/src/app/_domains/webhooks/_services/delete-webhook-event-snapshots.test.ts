import { describe, expect, it } from "vitest";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import { inMemoryWebhookSnapshotStore } from "./_in-memory-webhook-snapshot-store";
import { deleteWebhookEventSnapshots } from "./delete-webhook-event-snapshots";

const NOW = new Date(Date.UTC(2026, 11, 4, 12));
const EARLIER = new Date(Date.UTC(2026, 11, 3, 12));
const PAYLOAD = { id: "evt_abc", type: "feedback.created", data: {} };

function event(id: string, feedbackId: string | null, projectId: string) {
  return {
    id,
    publicId: `evt_${id}`,
    snapshots: { 1: PAYLOAD },
    feedbackId,
    projectId,
  };
}

function delivery(
  id: string,
  webhookEventId: string,
  status: WebhookDeliveryStatus,
) {
  const isFinished = status === "succeeded" || status === "failed";
  return {
    id,
    webhookEventId,
    createdAt: EARLIER,
    status,
    nextAttemptAt: status === "retrying" ? NOW : null,
    stopReason: null,
    completedAt: isFinished ? EARLIER : null,
  };
}

function setup() {
  return inMemoryWebhookSnapshotStore({
    events: [
      event("event_1", "feedback_1", "project_1"),
      event("event_2", "feedback_2", "project_1"),
      event("event_3", "feedback_3", "project_1"),
      event("event_4", "feedback_4", "project_2"),
    ],
    deliveries: [
      delivery("pending_1", "event_1", "pending"),
      delivery("retrying_1", "event_1", "retrying"),
      delivery("succeeded_1", "event_1", "succeeded"),
      delivery("failed_1", "event_1", "failed"),
      delivery("retrying_2", "event_2", "retrying"),
      delivery("retrying_3", "event_3", "retrying"),
      delivery("retrying_4", "event_4", "retrying"),
    ],
    attempts: [
      { id: "attempt_1", deliveryId: "retrying_1" },
      { id: "attempt_2", deliveryId: "succeeded_1" },
    ],
  });
}

const payloadDeleted = {
  status: "failed",
  stopReason: "payload_deleted",
  completedAt: NOW,
  nextAttemptAt: null,
};

function byId<T extends { id: string }>(rows: T[], id: string) {
  return rows.find((row) => row.id === id);
}

describe("deleteWebhookEventSnapshots", () => {
  describe("for Feedback ids", () => {
    it("clears the snapshots of their Webhook events only", async () => {
      const fixture = setup();

      await deleteWebhookEventSnapshots(
        { feedbackIds: ["feedback_1", "feedback_2"] },
        { store: fixture.store, now: () => NOW },
      );

      expect(
        fixture.events.map(({ id, snapshots }) => [id, snapshots[1] ?? null]),
      ).toEqual([
        ["event_1", null],
        ["event_2", null],
        ["event_3", PAYLOAD],
        ["event_4", PAYLOAD],
      ]);
    });

    it("fails their Deliveries under way with the payload deleted reason and a completion time", async () => {
      const fixture = setup();

      await deleteWebhookEventSnapshots(
        { feedbackIds: ["feedback_1", "feedback_2"] },
        { store: fixture.store, now: () => NOW },
      );

      expect(byId(fixture.deliveries, "pending_1")).toMatchObject(
        payloadDeleted,
      );
      expect(byId(fixture.deliveries, "retrying_1")).toMatchObject(
        payloadDeleted,
      );
      expect(byId(fixture.deliveries, "retrying_2")).toMatchObject(
        payloadDeleted,
      );
    });

    it("leaves succeeded and failed Deliveries as they are", async () => {
      const fixture = setup();
      const before = setup();

      await deleteWebhookEventSnapshots(
        { feedbackIds: ["feedback_1"] },
        { store: fixture.store, now: () => NOW },
      );

      expect(byId(fixture.deliveries, "succeeded_1")).toEqual(
        byId(before.deliveries, "succeeded_1"),
      );
      expect(byId(fixture.deliveries, "failed_1")).toEqual(
        byId(before.deliveries, "failed_1"),
      );
    });

    it("keeps the Attempts already made", async () => {
      const fixture = setup();

      await deleteWebhookEventSnapshots(
        { feedbackIds: ["feedback_1"] },
        { store: fixture.store, now: () => NOW },
      );

      expect(fixture.attempts).toEqual(setup().attempts);
    });

    it("leaves the Webhook events about other Feedback untouched", async () => {
      const fixture = setup();
      const before = setup();

      await deleteWebhookEventSnapshots(
        { feedbackIds: ["feedback_1"] },
        { store: fixture.store, now: () => NOW },
      );

      expect(fixture.events.slice(1)).toEqual(before.events.slice(1));
      expect(byId(fixture.deliveries, "retrying_2")).toEqual(
        byId(before.deliveries, "retrying_2"),
      );
    });

    it("does nothing for no Feedback", async () => {
      const fixture = setup();

      await deleteWebhookEventSnapshots(
        { feedbackIds: [] },
        { store: fixture.store, now: () => NOW },
      );

      expect(fixture.events).toEqual(setup().events);
      expect(fixture.deliveries).toEqual(setup().deliveries);
    });
  });

  describe("for a Project id", () => {
    it("clears the snapshot of every Webhook event of the Project and fails their Deliveries under way", async () => {
      const fixture = setup();

      await deleteWebhookEventSnapshots(
        { projectId: "project_1" },
        { store: fixture.store, now: () => NOW },
      );

      expect(
        fixture.events.map(({ id, snapshots }) => [id, snapshots[1] ?? null]),
      ).toEqual([
        ["event_1", null],
        ["event_2", null],
        ["event_3", null],
        ["event_4", PAYLOAD],
      ]);
      for (const id of [
        "pending_1",
        "retrying_1",
        "retrying_2",
        "retrying_3",
      ]) {
        expect(byId(fixture.deliveries, id)).toMatchObject(payloadDeleted);
      }
      expect(byId(fixture.deliveries, "succeeded_1")?.status).toBe("succeeded");
      expect(byId(fixture.deliveries, "retrying_4")?.status).toBe("retrying");
    });

    it("clears the snapshot of every Payload version of the Feedback's events", async () => {
      const fixture = inMemoryWebhookSnapshotStore({
        events: [
          {
            ...event("event_1", "feedback_1", "project_1"),
            snapshots: { 1: PAYLOAD, 2: { version: 2 } },
          },
        ],
      });

      await deleteWebhookEventSnapshots(
        { feedbackIds: ["feedback_1"] },
        { store: fixture.store, now: () => NOW },
      );

      expect(fixture.events[0]?.snapshots).toEqual({});
    });

    it("covers a Webhook event whose Feedback is already gone", async () => {
      const fixture = inMemoryWebhookSnapshotStore({
        events: [event("event_1", null, "project_1")],
        deliveries: [delivery("retrying_1", "event_1", "retrying")],
      });

      await deleteWebhookEventSnapshots(
        { projectId: "project_1" },
        { store: fixture.store, now: () => NOW },
      );

      expect(fixture.events[0]?.snapshots).toEqual({});
      expect(fixture.deliveries[0]).toMatchObject(payloadDeleted);
    });
  });
});
