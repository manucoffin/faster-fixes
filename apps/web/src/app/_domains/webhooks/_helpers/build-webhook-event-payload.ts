import {
  type FeedbackStatus,
  readAgentTranscript,
  toAgentFeedbackListItem,
  toLegacyFeedbackDescription,
  toLegacyFeedbackStatus,
} from "@/app/_domains/feedback";
import { buildFeedbackDashboardUrl } from "@/app/_domains/integration";

/** Who drove a Status change, as the internal status-change event names it. */
type InternalStatusActor = "user" | "agent" | "tracker";

// The internal `agent` is any API token caller: the API is its public name.
const PUBLIC_STATUS_ACTOR = {
  user: "user",
  agent: "api",
  tracker: "tracker",
} as const satisfies Record<InternalStatusActor, string>;

type WebhookEventFacts = {
  /** The Webhook event's public id, `evt_…`. */
  id: string;
  /** When the thing happened, not when it is published or sent. */
  occurredAt: Date;
} & (
  | { type: "feedback.created" }
  | {
      type: "feedback.status_changed";
      status: FeedbackStatus;
      previousStatus: FeedbackStatus;
      actor: InternalStatusActor;
    }
);

type PublishedFeedback = Parameters<typeof toAgentFeedbackListItem>[0] & {
  project: { id: string; name: string; organizationId: string };
  video: { id: string; title: string } | null;
  transcript: {
    state: string;
    language: string | null;
    sentences: unknown;
    firstSentence: string;
  } | null;
};

type BuildWebhookEventPayloadInput = {
  feedback: PublishedFeedback;
  event: WebhookEventFacts;
  /** Already signed, or `null` with no Screenshot. */
  screenshotUrl: string | null;
  /** The instance URL the dashboard link is built on. */
  baseUrl: string;
};

/**
 * The body of a Webhook event, for both types: an envelope around the Feedback
 * in the shape of an API listing item, plus its whole transcript, its Video,
 * its dashboard URL. Every key is always present; the shape evolves by
 * additions only (ADR-0032).
 */
export function buildWebhookEventPayload({
  feedback,
  event,
  screenshotUrl,
  baseUrl,
}: BuildWebhookEventPayloadInput) {
  const item = toAgentFeedbackListItem(feedback, screenshotUrl);
  const recording = item.recording && {
    ...item.recording,
    // The whole transcript leaves in a Webhook event (ADR-0028 as amended).
    transcript:
      item.recording.form === "narrated"
        ? readAgentTranscript(feedback.transcript)
        : null,
  };
  // Payload version 1 publishes the Description as `comment`.
  const publishedFeedback = {
    ...toLegacyFeedbackDescription(item),
    // The Status this event reports, not a later one the row may hold, in
    // the words of Payload version 1.
    status: toLegacyFeedbackStatus(
      event.type === "feedback.status_changed" ? event.status : item.status,
    ),
    createdAt: item.createdAt.toISOString(),
    recording,
    video: feedback.video && {
      id: feedback.video.id,
      title: feedback.video.title,
    },
    url: buildFeedbackDashboardUrl(feedback, { baseUrl }),
  };
  const omitted: string[] = [];

  return {
    id: event.id,
    type: event.type,
    createdAt: event.occurredAt.toISOString(),
    organization: { id: feedback.project.organizationId },
    project: { id: feedback.project.id, name: feedback.project.name },
    data:
      event.type === "feedback.status_changed"
        ? {
            feedback: publishedFeedback,
            previousStatus: toLegacyFeedbackStatus(event.previousStatus),
            actor: PUBLIC_STATUS_ACTOR[event.actor],
          }
        : { feedback: publishedFeedback },
    omitted,
  };
}

/** @public Read by the size fallback and publication of #670 and #671. */
export type WebhookEventPayload = ReturnType<typeof buildWebhookEventPayload>;
