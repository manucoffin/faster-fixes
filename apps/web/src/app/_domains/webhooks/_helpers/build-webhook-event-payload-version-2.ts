import type { FeedbackPriority, FeedbackStatus } from "@/app/_domains/feedback";
import type {
  ApiV2Actor,
  ApiV2Comment,
} from "@/server/api-v2/routes/comment-schema";
import type { ApiV2Feedback } from "@/server/api-v2/routes/feedback-schema";

type ApiV2Attachment = ApiV2Feedback["attachments"][number];
type ApiV2Recording = NonNullable<ApiV2Feedback["recording"]>;

/**
 * The v2 `Feedback` as a payload carries it. A payload is stored and sent
 * again for days, so the short-lived links are `null` (the API gives a fresh
 * one) and the Feedback link, a secret, is never published.
 */
export type PublishedApiFeedback = Omit<
  ApiV2Feedback,
  "attachments" | "recording" | "feedback_link"
> & {
  attachments: (Omit<ApiV2Attachment, "url" | "url_expires_at"> & {
    url: null;
    url_expires_at: null;
  })[];
  recording: (Omit<ApiV2Recording, "url"> & { url: null }) | null;
  feedback_link: null;
};

/**
 * The API's Feedback with the four values a payload neutralises:
 * `screenshot_url` is already signed for seven days by the publication; each
 * Attachment's `url` and `url_expires_at`, the Recording's `url` and
 * `feedback_link` are `null`.
 */
export function toPublishedApiFeedback(
  feedback: ApiV2Feedback,
): PublishedApiFeedback {
  return {
    ...feedback,
    attachments: feedback.attachments.map((attachment) => ({
      ...attachment,
      url: null,
      url_expires_at: null,
    })),
    recording: feedback.recording && { ...feedback.recording, url: null },
    feedback_link: null,
  };
}

type ApiV2CommentAttachment = ApiV2Comment["attachments"][number];

/** The v2 `Comment` as a payload carries it: its Attachments with no link. */
export type PublishedApiComment = Omit<ApiV2Comment, "attachments"> & {
  attachments: (Omit<ApiV2CommentAttachment, "url" | "url_expires_at"> & {
    url: null;
    url_expires_at: null;
  })[];
};

/** The API's Comment with each Attachment's `url` and `url_expires_at` `null`. */
export function toPublishedApiComment(
  comment: ApiV2Comment,
): PublishedApiComment {
  return {
    ...comment,
    attachments: comment.attachments.map((attachment) => ({
      ...attachment,
      url: null,
      url_expires_at: null,
    })),
  };
}

type FromTo<TValue> = { from: TValue; to: TValue };

/**
 * What a `feedback.updated` reports changed, only the keys that did, with the
 * values the write set.
 */
export type FeedbackChanges = {
  /** Member ids. */
  assignee?: FromTo<string | null>;
  priority?: FromTo<FeedbackPriority | null>;
  /** `YYYY-MM-DD`. */
  due_date?: FromTo<string | null>;
  /** Label ids. */
  labels?: { added: string[]; removed: string[] };
  /** "No reply needed". */
  awaiting_reply?: { from: true; to: false };
  /** The Description was rewritten: the fact only, the text is in the Feedback. */
  description?: true;
};

/** What happened, as the version 2 envelope reports it. */
export type WebhookEventVersion2Facts = {
  /** The Webhook event's public id, `evt_…`. */
  id: string;
  /** When the thing happened, not when it is published or sent. */
  occurredAt: Date;
} & (
  | { type: "feedback.created" }
  | {
      type: "feedback.status_changed";
      /** The Status the change set, whatever the Feedback holds now. */
      status: FeedbackStatus;
      previousStatus: FeedbackStatus;
    }
  | {
      type: "feedback.updated";
      changes: FeedbackChanges;
      /** Every Label id the write left, set when it changed the Labels. */
      labelIds?: string[];
    }
  | {
      type: "comment.created";
      /** The Comment as API v2 returns it. */
      comment: ApiV2Comment;
    }
);

type BuildWebhookEventPayloadVersion2Input = {
  /** The Feedback as API v2 returns it, its Screenshot signed for the event. */
  feedback: ApiV2Feedback;
  organizationId: string;
  /** Who made the change, with the name of that time. */
  actor: ApiV2Actor;
  event: WebhookEventVersion2Facts;
};

type WebhookEventVersion2Data =
  | { feedback: PublishedApiFeedback }
  | { feedback: PublishedApiFeedback; previous_status: FeedbackStatus }
  | { feedback: PublishedApiFeedback; changes: FeedbackChanges }
  | { comment: PublishedApiComment; feedback: PublishedApiFeedback };

function toEventData(
  feedback: PublishedApiFeedback,
  event: WebhookEventVersion2Facts,
): WebhookEventVersion2Data {
  switch (event.type) {
    case "feedback.created":
      return { feedback };
    case "feedback.status_changed":
      return {
        // The Status this event reports, not a later one the row may hold.
        feedback: { ...feedback, status: event.status },
        previous_status: event.previousStatus,
      };
    case "feedback.updated":
      return {
        feedback: withValuesSet(feedback, event),
        changes: event.changes,
      };
    case "comment.created":
      return { comment: toPublishedApiComment(event.comment), feedback };
  }
}

/** The Feedback with the values the write set, whatever the row holds now. */
function withValuesSet(
  feedback: PublishedApiFeedback,
  {
    changes,
    labelIds,
  }: Extract<WebhookEventVersion2Facts, { type: "feedback.updated" }>,
): PublishedApiFeedback {
  return {
    ...feedback,
    ...(changes.assignee && { assignee: changes.assignee.to }),
    ...(changes.priority && { priority: changes.priority.to }),
    ...(changes.due_date && { due_date: changes.due_date.to }),
    ...(labelIds && { labels: labelIds }),
    ...(changes.awaiting_reply && {
      awaiting_reply: false,
      awaiting_reply_since: null,
    }),
  };
}

/**
 * The body of a Webhook event in Payload version 2: an envelope naming the
 * Actor around the Feedback as API v2 returns it. Every key is always
 * present, `null` without a value.
 */
export function buildWebhookEventPayloadVersion2({
  feedback,
  organizationId,
  actor,
  event,
}: BuildWebhookEventPayloadVersion2Input) {
  const omitted: string[] = [];
  return {
    id: event.id,
    type: event.type,
    created_at: event.occurredAt.toISOString(),
    organization: { id: organizationId },
    project: { id: feedback.project.id, name: feedback.project.name },
    actor,
    data: toEventData(toPublishedApiFeedback(feedback), event),
    omitted,
  };
}

export type WebhookEventPayloadVersion2 = ReturnType<
  typeof buildWebhookEventPayloadVersion2
>;
