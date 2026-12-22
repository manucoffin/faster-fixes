import type {
  ApiV2Actor,
  ApiV2Comment,
} from "@/server/api-v2/routes/comment-schema";
import type { ApiV2Feedback } from "@/server/api-v2/routes/feedback-schema";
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
  apiFeedbacks = [],
  apiComments = [],
  creationActors = {},
}: {
  /** Each with its `project.organizationId`, as the Prisma store reads it. */
  feedbacks?: PublishableFeedback[];
  /** The same Feedbacks as API v2 returns them. */
  apiFeedbacks?: ApiV2Feedback[];
  /** The Comments as API v2 returns them, each with the Actor of its posting. */
  apiComments?: { comment: ApiV2Comment; actor: ApiV2Actor }[];
  /** The Actor of each Feedback's creation, by Feedback id. */
  creationActors?: Record<string, ApiV2Actor>;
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
    readApiFeedback({ feedbackId, screenshotUrl }) {
      const feedback = apiFeedbacks.find(({ id }) => id === feedbackId);
      // The read takes the link the publication signed, as the Prisma one does.
      return Promise.resolve(
        feedback ? { ...feedback, screenshot_url: screenshotUrl } : null,
      );
    },
    readApiComment({ commentId }) {
      return Promise.resolve(
        apiComments.find(({ comment }) => comment.id === commentId) ?? null,
      );
    },
    findCreationActor(feedbackId) {
      return Promise.resolve(creationActors[feedbackId] ?? null);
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
