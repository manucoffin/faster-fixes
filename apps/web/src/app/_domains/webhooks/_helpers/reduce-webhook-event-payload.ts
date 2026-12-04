import type { WebhookEventPayload } from "./build-webhook-event-payload";
import { WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES } from "./webhook-limits";

type PublishedFeedback = WebhookEventPayload["data"]["feedback"];

type FeedbackReference = Pick<PublishedFeedback, "id" | "status" | "url">;

type ReducedData<Data> = Data extends { feedback: PublishedFeedback }
  ? Omit<Data, "feedback"> & { feedback: PublishedFeedback | FeedbackReference }
  : never;

/** A Webhook event payload that fits the ceiling, as stored in the snapshot. */
type ReducedWebhookEventPayload = Omit<WebhookEventPayload, "data"> & {
  data: ReducedData<WebhookEventPayload["data"]>;
};

type Stage = {
  /** The path of the removed field under `data.feedback`. */
  omitted: string;
  /** The Feedback without the field, or `null` when there is nothing to remove. */
  remove: (feedback: PublishedFeedback) => PublishedFeedback | null;
};

// In this order, so the most useful content goes last (#666, "Size fallback").
const STAGES: Stage[] = [
  {
    omitted: "diagnosticTrail",
    remove: (feedback) =>
      feedback.diagnosticTrail === null
        ? null
        : { ...feedback, diagnosticTrail: null },
  },
  {
    omitted: "metadata",
    remove: (feedback) =>
      feedback.metadata === null ? null : { ...feedback, metadata: null },
  },
  {
    omitted: "recording.transcript.sentences",
    remove: (feedback) => {
      const recording = feedback.recording;
      if (!recording?.transcript?.sentences.length) return null;
      return {
        ...feedback,
        recording: {
          ...recording,
          transcript: { ...recording.transcript, sentences: [] },
        },
      };
    },
  },
];

function measureBytes(payload: ReducedWebhookEventPayload) {
  return new TextEncoder().encode(JSON.stringify(payload)).byteLength;
}

/**
 * Brings a Webhook event payload under the ceiling by removing whole fields in
 * a fixed order, stopping as soon as it fits, and names each removal in
 * `omitted`, so a Webhook event is never lost to size. Nothing is cut inside
 * a text.
 */
export function reduceWebhookEventPayload(
  payload: WebhookEventPayload,
): ReducedWebhookEventPayload {
  if (measureBytes(payload) <= WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES) {
    return payload;
  }

  let feedback = payload.data.feedback;
  const omitted: string[] = [];
  for (const stage of STAGES) {
    const reduced = stage.remove(feedback);
    if (!reduced) continue;
    feedback = reduced;
    omitted.push(stage.omitted);
    const candidate = {
      ...payload,
      data: { ...payload.data, feedback },
      omitted: [...omitted],
    };
    if (measureBytes(candidate) <= WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES) {
      return candidate;
    }
  }

  // The last stage covers every earlier removal, so it replaces their names.
  return {
    ...payload,
    data: {
      ...payload.data,
      feedback: { id: feedback.id, status: feedback.status, url: feedback.url },
    },
    omitted: ["feedback"],
  };
}
