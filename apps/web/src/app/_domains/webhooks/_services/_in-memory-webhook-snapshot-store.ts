import { isWebhookEventPayloadDeleted } from "../_helpers/is-webhook-event-payload-deleted";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";
import type {
  WebhookEventsAbout,
  WebhookSnapshotStore,
} from "./_webhook-snapshot-store";

type StoredEvent = {
  id: string;
  publicId: string;
  /** The body of each Payload version, by version; a removed one is absent. */
  snapshots: Partial<Record<number, unknown>>;
  feedbackId: string | null;
  projectId: string | null;
};

type StoredDelivery = {
  id: string;
  webhookEventId: string;
  createdAt: Date;
  status: WebhookDeliveryStatus;
  nextAttemptAt: Date | null;
  stopReason: WebhookDeliveryStopReason | null;
  completedAt: Date | null;
};

type StoredAttempt = { id: string; deliveryId: string };

const UNDER_WAY: readonly WebhookDeliveryStatus[] = ["pending", "retrying"];

function isAbout(event: StoredEvent, about: WebhookEventsAbout) {
  return "feedbackIds" in about
    ? event.feedbackId !== null && about.feedbackIds.includes(event.feedbackId)
    : event.projectId === about.projectId;
}

/**
 * A snapshot store over arrays, for tests: `events`, `deliveries` and
 * `attempts` hold the current state.
 */
export function inMemoryWebhookSnapshotStore({
  events = [],
  deliveries = [],
  attempts = [],
}: {
  events?: StoredEvent[];
  deliveries?: StoredDelivery[];
  attempts?: StoredAttempt[];
} = {}) {
  const state = {
    events: events.map((event) => ({
      ...event,
      snapshots: { ...event.snapshots },
    })),
    deliveries: deliveries.map((delivery) => ({ ...delivery })),
    attempts: attempts.map((attempt) => ({ ...attempt })),
  };

  const store: WebhookSnapshotStore = {
    clearWebhookEventPayloads(about) {
      for (const event of state.events) {
        if (isAbout(event, about)) event.snapshots = {};
      }
      return Promise.resolve();
    },
    failDeliveriesUnderWay({ about, stopReason, completedAt }) {
      const eventIds = new Set(
        state.events
          .filter((event) => isAbout(event, about))
          .map(({ id }) => id),
      );
      for (const delivery of state.deliveries) {
        if (
          eventIds.has(delivery.webhookEventId) &&
          UNDER_WAY.includes(delivery.status)
        ) {
          Object.assign(delivery, {
            status: "failed",
            stopReason,
            completedAt,
            nextAttemptAt: null,
          });
        }
      }
      return Promise.resolve();
    },
    deleteDeliveriesCreatedBefore(cutoff) {
      const expired = new Set(
        state.deliveries
          .filter(({ createdAt }) => createdAt < cutoff)
          .map(({ id }) => id),
      );
      remove(state.deliveries, ({ id }) => expired.has(id));
      remove(state.attempts, ({ deliveryId }) => expired.has(deliveryId));
      return Promise.resolve(expired.size);
    },
    deleteWebhookEventsWithoutDelivery() {
      const delivered = new Set(
        state.deliveries.map(({ webhookEventId }) => webhookEventId),
      );
      return Promise.resolve(
        remove(state.events, ({ id }) => !delivered.has(id)),
      );
    },
    clearOrphanedWebhookEventPayloads() {
      let cleared = 0;
      for (const event of state.events) {
        const hasSnapshot = Object.keys(event.snapshots).length > 0;
        // Any non-null payload: only the references decide here.
        if (
          hasSnapshot &&
          isWebhookEventPayloadDeleted({ ...event, payload: {} })
        ) {
          event.snapshots = {};
          cleared += 1;
        }
      }
      return Promise.resolve(cleared);
    },
  };

  return { store, ...state };
}

/** Removes in place, so the arrays handed to the test stay current. */
function remove<T>(rows: T[], shouldRemove: (row: T) => boolean): number {
  const kept = rows.filter((row) => !shouldRemove(row));
  const removed = rows.length - kept.length;
  rows.splice(0, rows.length, ...kept);
  return removed;
}
