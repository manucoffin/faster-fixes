import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type {
  NewWebhookEvent,
  PublishableFeedback,
  PublishableWebhookEndpoint,
  WebhookEventStore,
} from "./_webhook-event-store";

type StoredDelivery = {
  id: string;
  webhookEventId: string;
  endpointId: string;
  status: WebhookDeliveryStatus;
  nextAttemptAt: Date | null;
  attemptCount: number;
};

export type StoredWebhookEvent = Omit<NewWebhookEvent, "endpointIds"> & {
  id: string;
};

/**
 * A Webhook event store over arrays, for tests: `feedbacks`, `endpoints`,
 * `events` and `deliveries` hold the current state.
 */
export function inMemoryWebhookEventStore({
  feedbacks = [],
  endpoints = [],
  events = [],
}: {
  /** Each with its `project.organizationId`, as the Prisma store reads it. */
  feedbacks?: PublishableFeedback[];
  endpoints?: (PublishableWebhookEndpoint & { organizationId: string })[];
  events?: StoredWebhookEvent[];
} = {}) {
  const state = {
    feedbacks: [...feedbacks],
    endpoints: [...endpoints],
    events: [...events],
    deliveries: [] as StoredDelivery[],
  };

  const store: WebhookEventStore = {
    findFeedback(feedbackId) {
      return Promise.resolve(
        state.feedbacks.find((feedback) => feedback.id === feedbackId) ?? null,
      );
    },
    hasWebhookEvent({ feedbackId, type }) {
      return Promise.resolve(
        state.events.some(
          (event) => event.feedbackId === feedbackId && event.type === type,
        ),
      );
    },
    listEndpoints(organizationId) {
      return Promise.resolve(
        state.endpoints
          .filter((endpoint) => endpoint.organizationId === organizationId)
          .map(
            ({
              id,
              eventTypes,
              coversAllProjects,
              projectIds,
              disabledAt,
              payloadVersion,
            }) => ({
              id,
              eventTypes: [...eventTypes],
              coversAllProjects,
              projectIds: [...projectIds],
              disabledAt,
              payloadVersion,
            }),
          ),
      );
    },
    createWebhookEvent({ endpointIds, ...event }) {
      const webhookEventId = `webhook_event_${state.events.length + 1}`;
      state.events.push({ ...event, id: webhookEventId });
      const created = endpointIds.map(
        (endpointId): StoredDelivery => ({
          id: `delivery_${webhookEventId}_${endpointId}`,
          webhookEventId,
          endpointId,
          status: "pending",
          nextAttemptAt: null,
          attemptCount: 0,
        }),
      );
      state.deliveries.push(...created);
      return Promise.resolve(
        created.map(({ id, endpointId }) => ({ deliveryId: id, endpointId })),
      );
    },
  };

  return { store, ...state };
}
