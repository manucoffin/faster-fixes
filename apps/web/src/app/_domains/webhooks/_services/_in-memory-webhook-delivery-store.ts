import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import type { WebhookDeliveryStopReason } from "../_types/webhook-delivery-stop-reason";
import type { WebhookEndpointDisabledCause } from "../_types/webhook-endpoint-disabled-cause";
import type { StoredSigningSecret } from "./_in-memory-webhook-endpoint-store";
import type { WebhookDeliveryLogStore } from "./_webhook-delivery-log-store";
import type { WebhookTestEventStore } from "./_webhook-test-event-store";
import type {
  NewWebhookAttempt,
  WebhookDeliveryStore,
} from "./_webhook-delivery-store";
import type { SendWebhookAttemptOutput } from "./send-webhook-attempt";

type StoredEndpoint = {
  id: string;
  url: string;
  disabledAt: Date | null;
  disabledCause?: WebhookEndpointDisabledCause | null;
  disabledById?: string | null;
  failingSince?: Date | null;
  failureEmailSent?: boolean;
  /** Defaults to 1. */
  payloadVersion?: number;
};

type StoredEvent = {
  id: string;
  publicId: string;
  /** The body of each Payload version, by version; a removed one is absent. */
  snapshots: Partial<Record<number, unknown>>;
  feedbackId: string | null;
  projectId: string | null;
  /** Defaults to `feedback.created`. */
  type?: string;
  organizationId?: string;
  occurredAt?: Date;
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
  /** Defaults to the epoch. */
  createdAt?: Date;
};

type StoredAttempt = NewWebhookAttempt & { deliveryId: string };

const UNDER_WAY: readonly WebhookDeliveryStatus[] = ["pending", "retrying"];

/**
 * A Webhook delivery store over arrays, for tests: `endpoints`,
 * `signingSecrets`, `events`, `deliveries` and `attempts` hold the current
 * state, and a test may change them between two Attempts. `logStore` reads
 * the same state as the Delivery log does, and `testEventStore` writes a test
 * Webhook event into it.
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
    endpoints: endpoints.map((endpoint) => ({
      disabledCause: null,
      disabledById: null,
      failingSince: null,
      failureEmailSent: false,
      payloadVersion: 1,
      ...endpoint,
    })),
    signingSecrets: signingSecrets.map((secret) => ({ ...secret })),
    events: events.map((event) => ({
      ...event,
      snapshots: { ...event.snapshots },
    })),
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
        webhookEvent: {
          id: event.id,
          publicId: event.publicId,
          payload: event.snapshots[endpoint.payloadVersion] ?? null,
          feedbackId: event.feedbackId,
          projectId: event.projectId,
        },
        endpoint: {
          id: endpoint.id,
          url: endpoint.url,
          disabledAt: endpoint.disabledAt,
          failingSince: endpoint.failingSince,
          failureEmailSent: endpoint.failureEmailSent,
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
    recordAttempt({
      deliveryId,
      attempt,
      progress,
      endpointHealth,
      disabledAt,
    }) {
      state.attempts.push({ ...attempt, deliveryId });
      const delivery = state.deliveries.find(({ id }) => id === deliveryId);
      if (!delivery) return Promise.resolve();
      if (progress) Object.assign(delivery, progress);

      const endpoint = state.endpoints.find(
        ({ id }) => id === delivery.endpointId,
      );
      if (endpoint && endpointHealth) Object.assign(endpoint, endpointHealth);
      if (endpoint && disabledAt) {
        Object.assign(endpoint, {
          disabledAt,
          disabledCause: "faster_fixes",
          disabledById: null,
        });
        for (const other of state.deliveries) {
          if (
            other.endpointId === endpoint.id &&
            UNDER_WAY.includes(other.status)
          ) {
            Object.assign(other, {
              status: "failed",
              stopReason: "endpoint_disabled",
              completedAt: disabledAt,
              nextAttemptAt: null,
            });
          }
        }
      }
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
      if (event) event.snapshots = {};
      return Promise.resolve();
    },
  };

  const logStore: WebhookDeliveryLogStore = {
    listDeliveries({ endpointId, cursor, limit }) {
      const newestFirst = state.deliveries
        .filter((delivery) => delivery.endpointId === endpointId)
        .map((delivery) => ({
          ...delivery,
          createdAt: delivery.createdAt ?? new Date(0),
        }))
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id),
        );
      const start = cursor
        ? newestFirst.findIndex(({ id }) => id === cursor) + 1
        : 0;
      // A cursor that is no longer in the log ends it.
      if (cursor && start === 0) return Promise.resolve([]);

      return Promise.resolve(
        newestFirst.slice(start, start + limit).map((delivery) => {
          const attempts = state.attempts
            .filter((attempt) => attempt.deliveryId === delivery.id)
            .sort((a, b) => a.attemptedAt.getTime() - b.attemptedAt.getTime());
          const last = attempts.at(-1);
          return {
            id: delivery.id,
            status: delivery.status,
            isTest: delivery.isTest,
            eventType:
              state.events.find(({ id }) => id === delivery.webhookEventId)
                ?.type ?? "feedback.created",
            createdAt: delivery.createdAt,
            attemptCount: attempts.length,
            lastAttempt: last
              ? {
                  responseStatus: last.responseStatus,
                  durationMs: last.durationMs,
                }
              : null,
          };
        }),
      );
    },
    listDeliveryPage({ endpointId, statuses, direction, after, take }) {
      const sign = direction === "desc" ? -1 : 1;
      const byKey = (
        a: { createdAt: Date; id: string },
        b: { createdAt: Date; id: string },
      ) =>
        sign *
        (a.createdAt.getTime() - b.createdAt.getTime() ||
          a.id.localeCompare(b.id));

      return Promise.resolve(
        state.deliveries
          .filter(
            (delivery) =>
              delivery.endpointId === endpointId &&
              (statuses === null || statuses.includes(delivery.status)),
          )
          .map((delivery) => ({
            ...delivery,
            createdAt: delivery.createdAt ?? new Date(0),
          }))
          .filter(
            (delivery) =>
              after === null ||
              byKey(delivery, { createdAt: after.value, id: after.id }) > 0,
          )
          .sort(byKey)
          .slice(0, take)
          .map((delivery) => {
            const event = state.events.find(
              ({ id }) => id === delivery.webhookEventId,
            );
            return {
              id: delivery.id,
              status: delivery.status,
              isTest: delivery.isTest,
              webhookEvent: {
                publicId: event?.publicId ?? "",
                type: event?.type ?? "feedback.created",
              },
              attemptCount: state.attempts.filter(
                (attempt) => attempt.deliveryId === delivery.id,
              ).length,
              stopReason: delivery.stopReason,
              nextAttemptAt: delivery.nextAttemptAt,
              completedAt: delivery.completedAt,
              createdAt: delivery.createdAt,
            };
          }),
      );
    },
    findDelivery({ endpointId, deliveryId }) {
      const delivery = state.deliveries.find(
        ({ id, endpointId: owner }) =>
          id === deliveryId && owner === endpointId,
      );
      const event = state.events.find(
        ({ id }) => id === delivery?.webhookEventId,
      );
      if (!delivery || !event) return Promise.resolve(null);
      // A log fixture may leave its endpoints out: they read version 1.
      const payloadVersion =
        state.endpoints.find(({ id }) => id === endpointId)?.payloadVersion ??
        1;

      return Promise.resolve({
        id: delivery.id,
        status: delivery.status,
        isTest: delivery.isTest,
        createdAt: delivery.createdAt ?? new Date(0),
        completedAt: delivery.completedAt,
        nextAttemptAt: delivery.nextAttemptAt,
        stopReason: delivery.stopReason,
        webhookEvent: {
          publicId: event.publicId,
          type: event.type ?? "feedback.created",
          payload: event.snapshots[payloadVersion] ?? null,
          feedbackId: event.feedbackId,
          projectId: event.projectId,
        },
        attempts: state.attempts
          .map((attempt, index) => ({ ...attempt, id: `attempt_${index}` }))
          .filter((attempt) => attempt.deliveryId === delivery.id)
          .sort((a, b) => a.attemptedAt.getTime() - b.attemptedAt.getTime())
          .map(({ deliveryId: _, ...attempt }) => attempt),
      });
    },
  };

  const testEventStore: WebhookTestEventStore = {
    createTestDelivery({
      endpointId,
      createdAt,
      payload,
      payloadVersion,
      ...event
    }) {
      const webhookEventId = `event_${state.events.length + 1}`;
      const deliveryId = `delivery_${state.deliveries.length + 1}`;
      state.events.push({
        ...event,
        snapshots: { [payloadVersion]: payload },
        id: webhookEventId,
        feedbackId: null,
        projectId: null,
      });
      state.deliveries.push({
        id: deliveryId,
        webhookEventId,
        endpointId,
        status: "pending",
        isTest: true,
        nextAttemptAt: null,
        stopReason: null,
        completedAt: null,
        createdAt,
      });
      return Promise.resolve({ deliveryId });
    },
  };

  return { store, logStore, testEventStore, ...state };
}

export const success: SendWebhookAttemptOutput = {
  kind: "response",
  isSuccess: true,
  statusCode: 204,
  durationMs: 120,
  responseExcerpt: "ok",
};
export const serverError: SendWebhookAttemptOutput = {
  kind: "response",
  isSuccess: false,
  statusCode: 500,
  durationMs: 80,
  responseExcerpt: "boom",
};
export const timeout: SendWebhookAttemptOutput = {
  kind: "failure",
  isSuccess: false,
  reason: "timeout",
  durationMs: 10_000,
};

/** The Attempt number `index` of `delivery_1`, one an hour up to 2026-12-04 12:00 UTC. */
export function automaticAttempt(index: number) {
  return {
    deliveryId: "delivery_1",
    attemptedAt: new Date(Date.UTC(2026, 11, 4, 2 + index)),
    durationMs: 50,
    responseStatus: 500,
    failureReason: null,
    responseBody: null,
    requestHeaders: {},
    isManual: false,
  };
}

/** A succeeded Delivery to `endpoint_log`, about the event `event_<id>`. */
export function buildLoggedDelivery(id: string) {
  return {
    id,
    webhookEventId: `event_${id}`,
    endpointId: "endpoint_log",
    status: "succeeded" as const,
    isTest: false,
    nextAttemptAt: null,
    stopReason: null,
    completedAt: null,
  };
}
