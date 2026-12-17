import { buildFeedbackDashboardUrl } from "@/app/_domains/feedback";
import type {
  ApiV2Actor,
  ApiV2Comment,
} from "@/server/api-v2/routes/comment-schema";
import type { ApiV2Feedback } from "@/server/api-v2/routes/feedback-schema";
import type { WebhookEventType } from "../_types/webhook-event-type";
import type {
  buildWebhookEventPayloadVersion2,
  WebhookEventVersion2Facts,
} from "./build-webhook-event-payload-version-2";

type BuildWebhookEventPayloadVersion2Input = Parameters<
  typeof buildWebhookEventPayloadVersion2
>[0];

type BuildTestWebhookEventVersion2InputOptions = {
  type: WebhookEventType;
  /** The test Webhook event's public id, `evt_test_…`. */
  id: string;
  /** The endpoint's own Organization: the one real id of the envelope. */
  organizationId: string;
  /** The instance URL the dashboard link and the sample Screenshot are built on. */
  baseUrl: string;
  now: Date;
};

const SAMPLE_FEEDBACK_ID = "feedback_sample";
const SAMPLE_REVIEWER = { id: "reviewer_sample", name: "Sample Reviewer" };
const SAMPLE_MEMBER = { id: "member_sample", name: "Sample Member" };
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function iso(at: number): string {
  return new Date(at).toISOString();
}

/** The Reviewer's Reply that starts Awaiting reply, with a file. */
function buildSampleComment(baseUrl: string, at: number): ApiV2Comment {
  const commentId = "comment_sample";
  const repliedAt = iso(at - 4 * MINUTE);
  return {
    id: commentId,
    feedback_id: SAMPLE_FEEDBACK_ID,
    visibility: "reviewer",
    body: "It still fails after a refresh. The console shows the same error.",
    author: { type: "reviewer", reviewer: SAMPLE_REVIEWER },
    attachments: [
      {
        id: "attachment_sample_reply",
        filename: "console.png",
        content_type: "image/png",
        size: 48_211,
        status: "ready",
        feedback_id: SAMPLE_FEEDBACK_ID,
        comment_id: commentId,
        // Neutralised by the builder, as on the Feedback.
        url: `${baseUrl}/logo.png`,
        url_expires_at: iso(at + 5 * MINUTE),
        created_at: repliedAt,
        updated_at: repliedAt,
      },
    ],
    edited_at: null,
    notified_at: null,
    created_at: repliedAt,
    updated_at: repliedAt,
  };
}

function toEventFacts(
  type: WebhookEventType,
  id: string,
  occurredAt: Date,
  baseUrl: string,
  dueDate: string,
): WebhookEventVersion2Facts {
  switch (type) {
    case "feedback.created":
      return { id, occurredAt, type };
    case "feedback.status_changed":
      return {
        id,
        occurredAt,
        type,
        status: "in_progress",
        previousStatus: "new",
      };
    case "feedback.updated":
      // Every key of `changes` set, so a no-code tool learns them all.
      return {
        id,
        occurredAt,
        type,
        changes: {
          assignee: { from: null, to: SAMPLE_MEMBER.id },
          priority: { from: "medium", to: "high" },
          due_date: { from: null, to: dueDate },
          labels: { added: ["label_sample"], removed: ["label_sample_old"] },
          awaiting_reply: { from: true, to: false },
          description: true,
        },
        labelIds: ["label_sample"],
      };
    case "comment.created":
      return {
        id,
        occurredAt,
        type,
        comment: buildSampleComment(baseUrl, occurredAt.getTime()),
      };
  }
}

/** The Reviewer gives a Feedback and replies; a Member changes the rest. */
function toSampleActor(type: WebhookEventType): ApiV2Actor {
  return type === "feedback.created" || type === "comment.created"
    ? { type: "reviewer", reviewer: SAMPLE_REVIEWER }
    : { type: "user", user: SAMPLE_MEMBER, client: null };
}

/**
 * The version 2 builder's input for a test Webhook event: a fictitious page
 * Feedback with a Diagnostic Trail, a narrated Recording, an Attachment and
 * every triage field set, so every key a no-code tool maps carries a value of
 * its real kind. Only the keys of a Video Feedback (`video_id`, `selection`)
 * are `null`, as on any page Feedback. Fed to the real builder, so a test
 * event cannot drift from the real shape.
 */
export function buildTestWebhookEventVersion2Input({
  type,
  id,
  organizationId,
  baseUrl,
  now,
}: BuildTestWebhookEventVersion2InputOptions): BuildWebhookEventPayloadVersion2Input {
  const at = now.getTime();
  const createdAt = at - 5 * MINUTE;
  const dueDate = iso(at + 7 * DAY).slice(0, "YYYY-MM-DD".length);
  const feedback: ApiV2Feedback = {
    id: SAMPLE_FEEDBACK_ID,
    status: "new",
    description: "The Subscribe button does nothing when clicked.",
    project: { id: "project_sample", name: "Sample project" },
    reviewer: SAMPLE_REVIEWER,
    video_id: null,
    page_url: "https://example.com/pricing",
    selection: null,
    selector: "#pricing > .plan-pro > button",
    click_x: 64,
    click_y: 18,
    viewport_width: 1440,
    viewport_height: 900,
    browser_name: "Chrome",
    browser_version: "131",
    os: "macOS",
    // No stored object to sign: a static image the instance serves to anyone.
    screenshot_url: `${baseUrl}/logo.png`,
    metadata: {
      selection: {
        viewport: { width: 1440, height: 900 },
        element: { left: 620, top: 480, width: 200, height: 44 },
        click: { x: 64, y: 18 },
      },
    },
    diagnostic_trail: {
      console: [
        {
          level: "error",
          message:
            "TypeError: Cannot read properties of undefined (reading 'id')",
          occurred_at: iso(createdAt - 2_000),
          count: 1,
        },
      ],
      network: [
        {
          method: "POST",
          url: "https://example.com/api/subscribe",
          status: 500,
          duration_ms: 182,
          occurred_at: iso(createdAt - 2_200),
        },
      ],
      left_out: { console: 0, network: 0 },
    },
    custom_metadata: { userId: "user_sample", release: "1.4.0", beta: true },
    recording: {
      form: "narrated",
      duration_ms: 12_000,
      readable: true,
      started_at: iso(createdAt - 12_000),
      ended_at: iso(createdAt),
      steps: [
        {
          type: "click",
          occurred_at: iso(createdAt - 4_000),
          offset_ms: 8_000,
          label: "Subscribe",
          selector: "#pricing > .plan-pro > button",
          detail: null,
          gap_ms: null,
        },
      ],
      // Neutralised by the builder: a payload never carries a short-lived link.
      url: `${baseUrl}/logo.png`,
      transcript: {
        state: "ready",
        language: "en",
        sentences: [
          {
            text: "I click Subscribe and nothing happens.",
            started_at: iso(createdAt - 6_000),
            ended_at: iso(createdAt - 3_000),
          },
        ],
      },
    },
    attachments: [
      {
        id: "attachment_sample",
        filename: "steps.pdf",
        content_type: "application/pdf",
        size: 182_044,
        status: "ready",
        feedback_id: SAMPLE_FEEDBACK_ID,
        comment_id: null,
        url: `${baseUrl}/logo.png`,
        url_expires_at: iso(at + 5 * MINUTE),
        created_at: iso(createdAt),
        updated_at: iso(createdAt),
      },
    ],
    assignee: SAMPLE_MEMBER.id,
    labels: ["label_sample"],
    priority: "high",
    due_date: dueDate,
    awaiting_reply: true,
    awaiting_reply_since: iso(createdAt + MINUTE),
    feedback_link: null,
    dashboard_url: buildFeedbackDashboardUrl(
      { id: SAMPLE_FEEDBACK_ID, videoId: null },
      { baseUrl },
    ),
    created_at: iso(createdAt),
    updated_at: iso(at),
  };

  return {
    feedback,
    organizationId,
    actor: toSampleActor(type),
    event: toEventFacts(type, id, now, baseUrl, dueDate),
  };
}
