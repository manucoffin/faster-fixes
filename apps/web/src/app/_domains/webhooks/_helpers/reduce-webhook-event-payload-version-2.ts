import type {
  PublishedApiComment,
  PublishedApiFeedback,
  WebhookEventPayloadVersion2,
} from "./build-webhook-event-payload-version-2";
import { WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES } from "./webhook-limits";

type FeedbackReference = Pick<
  PublishedApiFeedback,
  "id" | "status" | "dashboard_url"
>;

type CommentReference = Pick<
  PublishedApiComment,
  "id" | "feedback_id" | "visibility"
>;

type WebhookEventVersion2Data = WebhookEventPayloadVersion2["data"];

/** `data` with its Feedback, and its Comment if any, possibly reduced. */
type ReducedWebhookEventVersion2Data =
  WebhookEventVersion2Data extends infer Data
    ? Data extends { comment: PublishedApiComment }
      ? Omit<Data, "feedback" | "comment"> & {
          feedback: PublishedApiFeedback | FeedbackReference;
          comment: PublishedApiComment | CommentReference;
        }
      : Omit<Data, "feedback"> & {
          feedback: PublishedApiFeedback | FeedbackReference;
        }
    : never;

/** A version 2 payload that fits the ceiling, as stored in the snapshot. */
type ReducedWebhookEventPayloadVersion2 = Omit<
  WebhookEventPayloadVersion2,
  "data"
> & { data: ReducedWebhookEventVersion2Data };

type Stage = {
  /** The path of the removed field under `data.feedback`. */
  omitted: string;
  /** The Feedback without the field, or `null` when there is nothing to remove. */
  remove: (feedback: PublishedApiFeedback) => PublishedApiFeedback | null;
};

// In this order, so the most useful content goes last, as in version 1.
const STAGES: Stage[] = [
  {
    omitted: "diagnostic_trail",
    remove: (feedback) =>
      feedback.diagnostic_trail === null
        ? null
        : { ...feedback, diagnostic_trail: null },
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

function measureBytes(payload: ReducedWebhookEventPayloadVersion2) {
  return new TextEncoder().encode(JSON.stringify(payload)).byteLength;
}

/**
 * Brings a version 2 payload under the ceiling by removing whole fields in a
 * fixed order, stopping as soon as it fits, and names each removal in
 * `omitted`. The Feedback stage keeps only its `id`, `status` and
 * `dashboard_url`; a Comment is kept through every stage, then left with its
 * `id`, `feedback_id` and `visibility` last.
 */
export function reduceWebhookEventPayloadVersion2(
  payload: WebhookEventPayloadVersion2,
): ReducedWebhookEventPayloadVersion2 {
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

  // The Feedback stage covers every earlier removal, so it replaces their names.
  const withFeedbackReference = {
    ...payload,
    data: {
      ...payload.data,
      feedback: {
        id: feedback.id,
        status: feedback.status,
        dashboard_url: feedback.dashboard_url,
      },
    },
    omitted: ["feedback"],
  };
  const { data } = withFeedbackReference;
  if (
    !("comment" in data) ||
    measureBytes(withFeedbackReference) <= WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES
  ) {
    return withFeedbackReference;
  }

  // The Comment is what a `comment.created` is about, so it goes last.
  return {
    ...withFeedbackReference,
    data: {
      ...data,
      comment: {
        id: data.comment.id,
        feedback_id: data.comment.feedback_id,
        visibility: data.comment.visibility,
      },
    },
    omitted: ["feedback", "comment"],
  };
}
