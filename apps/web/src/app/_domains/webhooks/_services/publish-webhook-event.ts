import type { ActorOf, FeedbackStatus } from "@/app/_domains/feedback";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";
import { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import type { ApiV2Actor } from "@/server/api-v2/routes/comment-schema";
import {
  buildWebhookEventPayloadVersion2,
  type WebhookEventVersion2Facts,
} from "../_helpers/build-webhook-event-payload-version-2";
import {
  type NamedStatusChangeActor,
  toStatusChangeWebhookActor,
} from "../_helpers/to-webhook-actor";
import { generateWebhookEventId } from "../_helpers/generate-webhook-event-id";
import { reduceWebhookEventPayload } from "../_helpers/reduce-webhook-event-payload";
import { reduceWebhookEventPayloadVersion2 } from "../_helpers/reduce-webhook-event-payload-version-2";
import { isInPayloadVersionCatalogue } from "../_helpers/webhook-event-type";
import { WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS } from "../_helpers/webhook-limits";
import type { WebhookEventType } from "../_types/webhook-event-type";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEventStore } from "./_prisma-webhook-event-store";
import type {
  PublishableWebhookEndpoint,
  PublishedDelivery,
  WebhookEventSnapshot,
  WebhookEventStore,
} from "./_webhook-event-store";
import { isWebhooksConfigured } from "./signing-secret-crypto";

type BuildSnapshotInput = Omit<
  Parameters<typeof buildWebhookEventPayload>[0],
  "event"
> & {
  /** What happened, with the Webhook event's public id. */
  event: PublishedEventFacts & { id: string };
};

/**
 * Builds the stored body of one Payload version, already under the ceiling,
 * reading from the store what that version needs. `null` when the Feedback is
 * gone meanwhile: the publication then stores nothing.
 */
type BuildWebhookEventSnapshot = (
  input: BuildSnapshotInput,
  store: WebhookEventStore,
) => unknown;

async function readVersion2Actor(
  event: BuildSnapshotInput["event"],
  feedbackId: string,
  store: WebhookEventStore,
): Promise<ApiV2Actor | null> {
  if (event.type === "feedback.status_changed") {
    if (event.changedBy) return toStatusChangeWebhookActor(event.changedBy);
    // An internal event sent before it carried the full Actor. No version 2
    // endpoint existed then, so this only keeps the publication whole.
    return event.origin
      ? { type: "tracker", tracker: event.origin }
      : { type: "system" };
  }
  return store.findCreationActor(feedbackId);
}

function toVersion2Facts(
  event: BuildSnapshotInput["event"],
): WebhookEventVersion2Facts {
  const { id, occurredAt } = event;
  return event.type === "feedback.created"
    ? { id, occurredAt, type: event.type }
    : {
        id,
        occurredAt,
        type: event.type,
        status: event.status,
        previousStatus: event.previousStatus,
      };
}

async function buildVersion2Snapshot(
  { feedback, event, screenshotUrl, baseUrl }: BuildSnapshotInput,
  store: WebhookEventStore,
) {
  const [apiFeedback, actor] = await Promise.all([
    store.readApiFeedback({ feedbackId: feedback.id, screenshotUrl, baseUrl }),
    readVersion2Actor(event, feedback.id, store),
  ]);
  if (!apiFeedback) return null;
  return reduceWebhookEventPayloadVersion2(
    buildWebhookEventPayloadVersion2({
      feedback: apiFeedback,
      organizationId: feedback.project.organizationId,
      // A Feedback with no creation entry was given by its Reviewer.
      actor: actor ?? { type: "reviewer", reviewer: apiFeedback.reviewer },
      event: toVersion2Facts(event),
    }),
  );
}

/**
 * One builder per Payload version. An endpoint whose version has none matches
 * nothing, so it is never sent a body built for another version.
 */
const WEBHOOK_EVENT_SNAPSHOT_BUILDERS: Partial<
  Record<number, BuildWebhookEventSnapshot>
> = {
  1: (input) => reduceWebhookEventPayload(buildWebhookEventPayload(input)),
  2: buildVersion2Snapshot,
};

type PublishWebhookEventInput = { feedbackId: string } & PublishedEventFacts;

/** What happened to the Feedback, as the internal event reported it. */
type PublishedEventFacts = {
  /** When the thing happened: the time of the internal event that reported it. */
  occurredAt: Date;
} & (
  | { type: "feedback.created" }
  | {
      type: "feedback.status_changed";
      status: FeedbackStatus;
      previousStatus: FeedbackStatus;
      actor: "user" | "agent" | "tracker";
      /** Set when a Tracker sync drove the change. */
      origin?: ActorOf<"tracker">["tracker"];
      /** The full Actor; absent from an internal event sent before it existed. */
      changedBy?: NamedStatusChangeActor;
    }
);

type PublishWebhookEventDependencies = {
  store: WebhookEventStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  isConfigured: boolean;
  generateId: () => string;
  signScreenshotUrl: (
    screenshot: { key: string },
    expiresInSeconds: number,
  ) => Promise<string>;
  baseUrl: string;
  snapshotBuilders: Partial<Record<number, BuildWebhookEventSnapshot>>;
};

function matchesWebhookEvent(
  endpoint: PublishableWebhookEndpoint,
  {
    type,
    projectId,
    origin,
  }: { type: WebhookEventType; projectId: string; origin: string },
  builders: PublishWebhookEventDependencies["snapshotBuilders"],
) {
  if (endpoint.disabledAt !== null) return false;
  if (!(endpoint.payloadVersion in builders)) return false;
  // A stored type outside the endpoint's version still sends nothing.
  if (!isInPayloadVersionCatalogue(endpoint.payloadVersion, type)) return false;
  if (!endpoint.eventTypes.includes(type)) return false;
  // Version 1's rules are frozen: a Feedback created through the API did not
  // exist when they were written, so its creation never reaches one.
  if (
    type === "feedback.created" &&
    origin === "api" &&
    endpoint.payloadVersion === 1
  ) {
    return false;
  }
  // A chosen list with no Project left matches nothing (ADR-0030).
  return endpoint.coversAllProjects || endpoint.projectIds.includes(projectId);
}

/**
 * Publishes something that happened to a Feedback: stores the Webhook event,
 * one snapshot per Payload version the matching endpoints need, and one
 * `pending` Delivery per endpoint that matches at this moment, and returns
 * each Delivery with its endpoint id. Sends nothing itself; each check stops
 * publication with nothing stored.
 */
export async function publishWebhookEvent(
  { feedbackId, occurredAt, ...event }: PublishWebhookEventInput,
  {
    store = prismaWebhookEventStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    isConfigured = isWebhooksConfigured(),
    generateId = generateWebhookEventId,
    signScreenshotUrl = getSignedAssetUrl,
    baseUrl = getAuthBaseUrl(),
    snapshotBuilders = WEBHOOK_EVENT_SNAPSHOT_BUILDERS,
  }: Partial<PublishWebhookEventDependencies> = {},
): Promise<PublishedDelivery[]> {
  if (!isConfigured) return [];

  const feedback = await store.findFeedback(feedbackId);
  if (!feedback) return [];

  const { organizationId, id: projectId } = feedback.project;

  // Read once, here: a Delivery created now runs whatever the Plan becomes.
  if (!(await hasWebhooksFeature(organizationId))) return [];

  // The second guard of "once": the shell already runs one creation per Feedback.
  if (
    event.type === "feedback.created" &&
    (await store.hasWebhookEvent({ feedbackId, type: event.type }))
  ) {
    return [];
  }

  const endpoints = await store.listEndpoints(organizationId);
  const matching = endpoints.filter((endpoint) =>
    matchesWebhookEvent(
      endpoint,
      { type: event.type, projectId, origin: feedback.origin },
      snapshotBuilders,
    ),
  );
  if (matching.length === 0) return [];

  // Signed once, whatever the number of snapshots.
  const screenshotUrl = feedback.screenshot
    ? await signScreenshotUrl(
        feedback.screenshot,
        WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS,
      )
    : null;
  const publicId = generateId();
  const input: BuildSnapshotInput = {
    feedback,
    event: { ...event, id: publicId, occurredAt },
    screenshotUrl,
    baseUrl,
  };
  const versions = [
    ...new Set(matching.map(({ payloadVersion }) => payloadVersion)),
  ].sort((a, b) => a - b);
  const snapshots: WebhookEventSnapshot[] = [];
  for (const payloadVersion of versions) {
    // Matching kept only the versions that have a builder.
    const build = snapshotBuilders[payloadVersion];
    if (!build) continue;
    const payload = await build(input, store);
    if (payload === null) return [];
    snapshots.push({ payloadVersion, payload });
  }

  return store.createWebhookEvent({
    publicId,
    type: event.type,
    organizationId,
    projectId,
    feedbackId,
    occurredAt,
    createdAt: now(),
    snapshots,
    endpointIds: matching.map(({ id }) => id),
  });
}

export type PublishWebhookEventOutput = Awaited<
  ReturnType<typeof publishWebhookEvent>
>;
