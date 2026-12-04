import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";
import type {
  WebhookEventsAbout,
  WebhookSnapshotStore,
} from "./_webhook-snapshot-store";

type StoredEvent = {
  id: string;
  payload: unknown;
  feedbackId: string | null;
  projectId: string | null;
};

type StoredDelivery = {
  id: string;
  webhookEventId: string;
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
    events: events.map((event) => ({ ...event })),
    deliveries: deliveries.map((delivery) => ({ ...delivery })),
    attempts: attempts.map((attempt) => ({ ...attempt })),
  };

  const store: WebhookSnapshotStore = {
    clearWebhookEventPayloads(about) {
      for (const event of state.events) {
        if (isAbout(event, about)) event.payload = null;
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
  };

  return { store, ...state };
}
