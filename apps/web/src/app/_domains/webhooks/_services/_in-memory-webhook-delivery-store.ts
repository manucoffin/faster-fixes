import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";
import type { StoredSigningSecret } from "./_in-memory-webhook-endpoint-store";
import type {
  NewWebhookAttempt,
  WebhookDeliveryStore,
} from "./_webhook-delivery-store";

type StoredEndpoint = { id: string; url: string; disabledAt: Date | null };

type StoredEvent = {
  id: string;
  publicId: string;
  payload: unknown;
  feedbackId: string | null;
  projectId: string | null;
};

type StoredDelivery = {
  id: string;
  webhookEventId: string;
  endpointId: string;
  status: WebhookDeliveryStatus;
  isTest: boolean;
  nextAttemptAt: Date | null;
  stopReason: WebhookDeliveryStopReason | null;
  completedAt: Date | null;
};

type StoredAttempt = NewWebhookAttempt & { deliveryId: string };

const UNDER_WAY: readonly WebhookDeliveryStatus[] = ["pending", "retrying"];

/**
 * A Webhook delivery store over arrays, for tests: `endpoints`,
 * `signingSecrets`, `events`, `deliveries` and `attempts` hold the current
 * state, and a test may change them between two Attempts.
 */
export function inMemoryWebhookDeliveryStore({
  endpoints = [],
  signingSecrets = [],
  events = [],
  deliveries = [],
  attempts = [],
}: {
  endpoints?: StoredEndpoint[];
  signingSecrets?: StoredSigningSecret[];
  events?: StoredEvent[];
  deliveries?: StoredDelivery[];
  attempts?: StoredAttempt[];
} = {}) {
  const state = {
    endpoints: endpoints.map((endpoint) => ({ ...endpoint })),
    signingSecrets: signingSecrets.map((secret) => ({ ...secret })),
    events: events.map((event) => ({ ...event })),
    deliveries: deliveries.map((delivery) => ({ ...delivery })),
    attempts: attempts.map((attempt) => ({ ...attempt })),
  };

  const store: WebhookDeliveryStore = {
    findDelivery(deliveryId) {
      const delivery = state.deliveries.find(({ id }) => id === deliveryId);
      const event = state.events.find(
        ({ id }) => id === delivery?.webhookEventId,
      );
      const endpoint = state.endpoints.find(
        ({ id }) => id === delivery?.endpointId,
      );
      if (!delivery || !event || !endpoint) return Promise.resolve(null);

      return Promise.resolve({
        id: delivery.id,
        status: delivery.status,
        isTest: delivery.isTest,
        nextAttemptAt: delivery.nextAttemptAt,
        webhookEvent: { ...event },
        endpoint: {
          ...endpoint,
          signingSecrets: state.signingSecrets
            .filter((secret) => secret.endpointId === endpoint.id)
            .map(({ endpointId: _, ...secret }) => secret),
        },
      });
    },
    countAutomaticAttempts(deliveryId) {
      return Promise.resolve(
        state.attempts.filter(
          (attempt) => attempt.deliveryId === deliveryId && !attempt.isManual,
        ).length,
      );
    },
    recordAttempt({ deliveryId, attempt, progress }) {
      state.attempts.push({ ...attempt, deliveryId });
      const delivery = state.deliveries.find(({ id }) => id === deliveryId);
      if (delivery) Object.assign(delivery, progress);
      return Promise.resolve();
    },
    failDelivery({ deliveryId, stopReason, completedAt }) {
      const delivery = state.deliveries.find(({ id }) => id === deliveryId);
      if (delivery && UNDER_WAY.includes(delivery.status)) {
        Object.assign(delivery, {
          status: "failed",
          stopReason,
          completedAt,
          nextAttemptAt: null,
        });
      }
      return Promise.resolve();
    },
    clearWebhookEventPayload(webhookEventId) {
      const event = state.events.find(({ id }) => id === webhookEventId);
      if (event) event.payload = null;
      return Promise.resolve();
    },
  };

  return { store, ...state };
}
