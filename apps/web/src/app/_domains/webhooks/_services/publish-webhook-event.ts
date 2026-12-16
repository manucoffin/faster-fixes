import type { FeedbackStatus } from "@/app/_domains/feedback";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";
import { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import { generateWebhookEventId } from "../_helpers/generate-webhook-event-id";
import { reduceWebhookEventPayload } from "../_helpers/reduce-webhook-event-payload";
import { WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS } from "../_helpers/webhook-limits";
import type { WebhookEventType } from "../_types/webhook-event-type";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEventStore } from "./_prisma-webhook-event-store";
import type {
  PublishableWebhookEndpoint,
  PublishedDelivery,
  WebhookEventStore,
} from "./_webhook-event-store";
import { isWebhooksConfigured } from "./signing-secret-crypto";

type PublishWebhookEventInput = {
  feedbackId: string;
  /** When the thing happened: the time of the internal event that reported it. */
  occurredAt: Date;
} & (
  | { type: "feedback.created" }
  | {
      type: "feedback.status_changed";
      status: FeedbackStatus;
      previousStatus: FeedbackStatus;
      actor: "user" | "agent" | "tracker";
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
};

function matchesWebhookEvent(
  endpoint: PublishableWebhookEndpoint,
  {
    type,
    projectId,
    origin,
  }: { type: WebhookEventType; projectId: string; origin: string },
) {
  if (endpoint.disabledAt !== null) return false;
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
 * its snapshot and one `pending` Delivery per endpoint that matches at this
 * moment, and returns each Delivery with its endpoint id. Sends nothing itself; each
 * check stops publication with nothing stored.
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
  const endpointIds = endpoints
    .filter((endpoint) =>
      matchesWebhookEvent(endpoint, {
        type: event.type,
        projectId,
        origin: feedback.origin,
      }),
    )
    .map((endpoint) => endpoint.id);
  if (endpointIds.length === 0) return [];

  const screenshotUrl = feedback.screenshot
    ? await signScreenshotUrl(
        feedback.screenshot,
        WEBHOOK_SCREENSHOT_URL_LIFE_SECONDS,
      )
    : null;
  const publicId = generateId();
  const payload = reduceWebhookEventPayload(
    buildWebhookEventPayload({
      feedback,
      event: { ...event, id: publicId, occurredAt },
      screenshotUrl,
      baseUrl,
    }),
  );

  return store.createWebhookEvent({
    publicId,
    type: event.type,
    organizationId,
    projectId,
    feedbackId,
    occurredAt,
    createdAt: now(),
    payload,
    endpointIds,
  });
}

export type PublishWebhookEventOutput = Awaited<
  ReturnType<typeof publishWebhookEvent>
>;
