import {
  FEEDBACK_PRIORITIES,
  FeedbackStatusEnum,
} from "@/app/_domains/feedback";
import { eventType, type EventType, type StandardSchemaV1 } from "inngest";
import { z } from "zod";

// The event registry of the durable function client. Each definition is both a
// trigger, which types `event.data` in the handler and validates it before the
// run starts, and the contract every emitter builds its payload against.
// The name strings are the running system's identity: never rename one.

export const feedbackCreatedEvent = eventType("feedback/created", {
  schema: z.object({
    feedbackId: z.string(),
    // Set when the Widget declared at creation that a Recording upload follows.
    recordingFollows: z.literal(true).optional(),
    // Set when the Feedback was created with its narrated Recording, already
    // stored: nothing follows.
    narratedRecording: z.literal(true).optional(),
  }),
});

// Emitted once a Recording uploaded after creation is linked to its Feedback,
// so a function holding back an Issue or an announcement can go on.
export const feedbackRecordingAttachedEvent = eventType(
  "feedback/recording-attached",
  { schema: z.object({ feedbackId: z.string() }) },
);

// Emitted once when a narrated Recording's transcript leaves `pending`, for
// ready, empty and unavailable alike, so a function holding back an Issue or
// an announcement can go on.
export const feedbackTranscriptSettledEvent = eventType(
  "feedback/transcript-settled",
  { schema: z.object({ feedbackId: z.string() }) },
);

// Emitted when a Member asks for a new try on an unavailable transcript, or
// for a first one on a narrated Recording received before the instance
// transcribed. Starts the same job as a new narrated Recording.
export const feedbackTranscriptRequestedEvent = eventType(
  "feedback/transcript-requested",
  { schema: z.object({ feedbackId: z.string() }) },
);

export const feedbackIntegrationIssueRequestedEvent = eventType(
  "feedback/integration-issue-requested",
  {
    schema: z.object({
      feedbackId: z.string(),
      target: z.enum(["github", "linear", "jira", "trello"]),
      // The Member who asked, the Actor of the Issue link's Activity entry.
      // Optional because an event already in flight at release has none.
      userId: z.string().optional(),
    }),
  },
);

export const feedbackStatusChangedEvent = eventType("feedback/status-changed", {
  schema: z.object({
    feedbackId: z.string(),
    newStatus: FeedbackStatusEnum,
    // Always set by the Status choke point. Optional because an event already
    // in flight at release has none, and the schema runs before every handler.
    previousStatus: FeedbackStatusEnum.optional(),
    // Set when a Tracker webhook drove the change, so that Tracker is not echoed back.
    origin: z.enum(["github", "linear", "jira", "trello"]).optional(),
    actor: z.enum(["user", "agent", "tracker"]),
    // The full Actor with its name at the change, which Payload version 2
    // publishes. Optional because an event already in flight at release has
    // none; `actor` and `origin` stay for version 1 and the Notification
    // channels.
    changedBy: z
      .discriminatedUnion("kind", [
        z.object({
          kind: z.literal("user"),
          userId: z.string(),
          name: z.string(),
          // The MCP client the Member acted through, absent from the dashboard.
          clientName: z.string().optional(),
        }),
        z.object({
          kind: z.literal("api"),
          apiTokenId: z.string(),
          name: z.string(),
        }),
        z.object({
          kind: z.literal("tracker"),
          tracker: z.enum(["github", "linear", "jira", "trello"]),
          name: z.string(),
        }),
      ])
      .optional(),
  }),
});

const fromToSchema = <TValue extends z.ZodType>(value: TValue) =>
  z.object({ from: value, to: value });

// Emitted once a write by a Member or an API token changed the triage fields
// of a Feedback or chose "No reply needed": one per write, whatever the number
// of fields. `changes` holds only what changed, with the values the write set.
// It publishes `feedback.updated` to Webhook endpoints.
export const feedbackUpdatedEvent = eventType("feedback/updated", {
  schema: z.object({
    feedbackId: z.string(),
    // The Actor with its name at the change.
    changedBy: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("user"),
        userId: z.string(),
        name: z.string(),
        // The MCP client the Member acted through, absent from the dashboard.
        clientName: z.string().optional(),
      }),
      z.object({
        kind: z.literal("api"),
        apiTokenId: z.string(),
        name: z.string(),
      }),
      // A Reviewer edits the Description, from the Widget or a Video review.
      z.object({
        kind: z.literal("reviewer"),
        reviewerId: z.string(),
        name: z.string(),
      }),
    ]),
    changes: z.object({
      // Member ids.
      assignee: fromToSchema(z.string().nullable()).optional(),
      priority: fromToSchema(z.enum(FEEDBACK_PRIORITIES).nullable()).optional(),
      // `YYYY-MM-DD`.
      dueDate: fromToSchema(z.string().nullable()).optional(),
      labels: z
        .object({
          added: z.array(z.string()),
          removed: z.array(z.string()),
          // Every Label id the write left on the Feedback, by Label name.
          labelIds: z.array(z.string()),
        })
        .optional(),
      awaitingReply: z
        .object({ from: z.literal(true), to: z.literal(false) })
        .optional(),
      // The fact only: the new text is read with the Feedback.
      description: z.literal(true).optional(),
    }),
  }),
});

// Emitted by the upload route when an accepted narrated Recording brings the
// Organization's count to its Plan's limit, on the cloud only. The handler
// asks the allowance again before telling the owners.
export const narratedRecordingLimitReachedEvent = eventType(
  "subscription/narrated-recording-limit-reached",
  { schema: z.object({ organizationId: z.string() }) },
);

// Emitted on the cloud when an email to a Reviewer brings the Organization to
// its Email ceiling, or when one is dropped because the ceiling is reached.
// The handler asks the ceiling again and claims the period's notice before
// telling the `owner` and `admin` Members, so repeats send nothing.
export const emailCeilingReachedEvent = eventType(
  "subscription/email-ceiling-reached",
  { schema: z.object({ organizationId: z.string() }) },
);

// Emitted once an Invite email was requested and counted, so the email leaves
// with retries off the request's path. The handler rebuilds the Reviewer link
// itself: the bare token never travels in an event.
export const reviewerInviteEmailRequestedEvent = eventType(
  "reviewer/invite-email.requested",
  {
    schema: z.object({
      reviewerId: z.string(),
      // The Member who sent it, its Reply-To. Absent when an API token sent it.
      invitedByUserId: z.string().optional(),
    }),
  },
);

// Emitted when a Reviewer asks for a confirmation link from the Feedback
// page or the Share link page. It names the Reviewer and the Feedback, never
// the address: the handler reads the address awaiting confirmation when it
// runs.
export const reviewerEmailConfirmationRequestedEvent = eventType(
  "reviewer/email-confirmation.requested",
  {
    schema: z.object({
      reviewerId: z.string(),
      // Null when asked from the Share link page, which has no Feedback.
      feedbackId: z.string().nullable(),
    }),
  },
);

// Emitted when something the Reviewer of a Feedback may be emailed about
// happens: a Reply of the team, or the Feedback becoming resolved. The handler waits for the window to close,
// keyed by the pair, then judges every condition once.
export const reviewerNotificationRequestedEvent = eventType(
  "reviewer/notification.requested",
  { schema: z.object({ reviewerId: z.string(), feedbackId: z.string() }) },
);

// Emitted once any Comment is stored: a Member's, a token's or the Reviewer's,
// Reply or Internal note, whatever `notify` says. It publishes
// `comment.created` to Webhook endpoints, and a Reply of the Reviewer alone
// starts the email to the Members who follow the Feedback.
export const commentCreatedEvent = eventType("comment/created", {
  schema: z.object({
    feedbackId: z.string(),
    commentId: z.string(),
    authorKind: z.enum(["reviewer", "user", "api"]),
  }),
});

export const userEmailVerifiedEvent = eventType("user/email-verified", {
  schema: z.object({ userId: z.string() }),
});

export const testimonialRequestCreatedEvent = eventType(
  "testimonial/request.created",
  { schema: z.object({ requestId: z.string() }) },
);

// Emitted when a pending Testimonial request leaves `pending` before its
// sequence ends, so the reminder is cancelled.
export const testimonialRequestClosedEvent = eventType(
  "testimonial/request.closed",
  { schema: z.object({ requestId: z.string() }) },
);

export const githubWebhookIssuesEvent = eventType("github/webhook.issues", {
  schema: z.object({
    action: z.string(),
    issueNumber: z.number(),
    issueState: z.string(),
    repoFullName: z.string(),
  }),
});

export const linearWebhookIssueEvent = eventType("linear/webhook.issue", {
  schema: z.object({
    action: z.string(),
    organizationId: z.string(),
    installationId: z.string(),
    // Linear's raw issue payload: its types are not installed.
    issue: z.record(z.string(), z.unknown()).optional(),
  }),
});

export const linearOAuthRevokedEvent = eventType("linear/oauth.revoked", {
  schema: z.object({ organizationId: z.string(), installationId: z.string() }),
});

export const jiraWebhookIssueEvent = eventType("jira/webhook.issue", {
  schema: z.object({
    installationId: z.string(),
    issueId: z.string(),
    webhookEvent: z.string(),
  }),
});

export const jiraOAuthRevokedEvent = eventType("jira/oauth.revoked", {
  schema: z.object({ installationId: z.string() }),
});

// A hint that a mirrored card moved, was archived or left the board. The sync
// re-reads the card, so the payload carries only what names it.
export const trelloWebhookCardEvent = eventType("trello/webhook.card", {
  schema: z.object({ projectTrelloLinkId: z.string(), cardId: z.string() }),
});

export const trelloOAuthRevokedEvent = eventType("trello/oauth.revoked", {
  schema: z.object({ installationId: z.string() }),
});

// Emitted once a Feedback is cleared for a Trello card, Recording wait included,
// so the creation itself can be throttled per Installation: Trello's rate limit
// is per token, and only this event carries the Installation.
export const trelloCardCreateRequestedEvent = eventType(
  "trello/card.create-requested",
  {
    schema: z.object({
      feedbackId: z.string(),
      installationId: z.string(),
      // The Member who asked for the card, absent when it was created on its own.
      userId: z.string().optional(),
    }),
  },
);

export const jiraWebhooksRefreshRequestedEvent = eventType(
  "jira/webhooks.refresh-requested",
  { schema: z.object({ installationId: z.string() }) },
);

// Starts one Delivery of a Webhook event to one Webhook endpoint. Internal: the
// name is never exposed and is distinct from the public Webhook event types.
// The handler reads everything else from the Delivery row. The endpoint id
// travels with it because a concurrency key is read on the triggering event.
export const webhookDeliveryRequestedEvent = eventType(
  "webhook/delivery.requested",
  { schema: z.object({ deliveryId: z.string(), endpointId: z.string() }) },
);

// Asks for the "first failed Delivery" email to the owners and admins of the
// endpoint's Organization: a Delivery to it failed its eighth Attempt, the
// first since its last success. The handler reads the endpoint again.
export const webhookEndpointDeliveryFailedEvent = eventType(
  "webhook/endpoint.delivery-failed",
  { schema: z.object({ endpointId: z.string() }) },
);

// Asks for the "endpoint Disabled" email to the owners and admins of the
// endpoint's Organization, once Faster Fixes disabled it after 5 days of
// failed Attempts. The handler checks it is still Disabled by Faster Fixes.
export const webhookEndpointDisabledEvent = eventType(
  "webhook/endpoint.disabled",
  { schema: z.object({ endpointId: z.string() }) },
);

type AnyEventType = EventType<
  string,
  StandardSchemaV1<Record<string, unknown>>
>;

type EventData<TEvent extends AnyEventType> =
  TEvent["schema"] extends StandardSchemaV1<infer TData> ? TData : never;

/**
 * Builds a `{ name, data }` payload for `inngest.send`, type-checked against
 * the event's schema. Not `EventType.create`: that one attaches a `validate`
 * closure and empty `id`, `ts` and `v` keys to the payload, and the handler
 * side validates against the same schema before any run starts.
 */
export function buildEvent<TEvent extends AnyEventType>(
  event: TEvent,
  data: EventData<TEvent>,
): { name: TEvent["name"]; data: EventData<TEvent> } {
  return { name: event.name, data };
}
