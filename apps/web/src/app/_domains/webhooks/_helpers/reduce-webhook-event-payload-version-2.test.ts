import { describe, expect, it } from "vitest";

import type { ApiV2Comment } from "@/server/api-v2/routes/comment-schema";
import type { ApiV2Feedback } from "@/server/api-v2/routes/feedback-schema";

import { buildWebhookEventPayloadVersion2 } from "./build-webhook-event-payload-version-2";
import { reduceWebhookEventPayloadVersion2 } from "./reduce-webhook-event-payload-version-2";
import { WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES } from "./webhook-limits";

const CEILING = WEBHOOK_EVENT_PAYLOAD_CEILING_BYTES;
// Over half the ceiling, so any two such fields together exceed it.
const LARGE = Math.ceil(CEILING * 0.6);

type Sizes = {
  description?: string;
  trail?: string | null;
  metadata?: string | null;
  sentence?: string | null;
};

/** A narrated Recording Feedback whose fields hold texts of the given sizes. */
function apiFeedbackWith({
  description = "The menu flickers",
  trail = "trail",
  metadata = "widget",
  sentence = "The menu flickers.",
}: Sizes): ApiV2Feedback {
  return {
    id: "feedback_1",
    status: "new",
    description,
    project: { id: "project_1", name: "Client site" },
    reviewer: { id: "reviewer_1", name: "Dana" },
    video_id: null,
    page_url: "https://client.test/checkout",
    selection: null,
    selector: null,
    click_x: null,
    click_y: null,
    viewport_width: 1280,
    viewport_height: 800,
    browser_name: "Chrome",
    browser_version: "120",
    os: "macOS",
    screenshot_url: null,
    metadata: metadata === null ? null : { source: metadata },
    diagnostic_trail:
      trail === null
        ? null
        : {
            console: [
              { level: "log", message: trail, occurred_at: null, count: 1 },
            ],
            network: [],
            left_out: null,
          },
    custom_metadata: null,
    recording: {
      form: "narrated",
      duration_ms: 4000,
      readable: true,
      started_at: null,
      ended_at: null,
      steps: [],
      url: "https://assets.example.test/recording?signed",
      transcript: {
        state: "ready",
        language: "en",
        sentences:
          sentence === null
            ? []
            : [{ text: sentence, started_at: null, ended_at: null }],
      },
    },
    attachments: [],
    assignee: null,
    labels: [],
    priority: null,
    due_date: null,
    awaiting_reply: false,
    awaiting_reply_since: null,
    feedback_link: null,
    dashboard_url: "https://app.example.com/inbox?feedbackId=feedback_1",
    created_at: "2026-01-02T03:04:05.000Z",
    updated_at: "2026-01-02T03:04:05.000Z",
  };
}

function payloadWith(sizes: Sizes) {
  return buildWebhookEventPayloadVersion2({
    feedback: apiFeedbackWith(sizes),
    organizationId: "org_1",
    actor: { type: "reviewer", reviewer: { id: "reviewer_1", name: "Dana" } },
    event: {
      id: "evt_1",
      type: "feedback.created",
      occurredAt: new Date("2026-03-04T05:06:07.000Z"),
    },
  });
}

/** A `comment.created` whose Feedback and Comment hold texts of the given sizes. */
function commentPayloadWith(sizes: Sizes & { commentBody?: string }) {
  const { commentBody = "Fixed on staging.", ...feedbackSizes } = sizes;
  const comment: ApiV2Comment = {
    id: "comment_1",
    feedback_id: "feedback_1",
    visibility: "internal",
    body: commentBody,
    author: {
      type: "user",
      user: { id: "member_1", name: "Alex Martin" },
      client: null,
    },
    attachments: [],
    edited_at: null,
    notified_at: null,
    created_at: "2026-03-04T05:06:07.000Z",
    updated_at: "2026-03-04T05:06:07.000Z",
  };
  return buildWebhookEventPayloadVersion2({
    feedback: apiFeedbackWith(feedbackSizes),
    organizationId: "org_1",
    actor: comment.author,
    event: {
      id: "evt_1",
      type: "comment.created",
      occurredAt: new Date("2026-03-04T05:06:07.000Z"),
      comment,
    },
  });
}

function bytes(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

describe("reduceWebhookEventPayloadVersion2", () => {
  it("leaves a payload under the ceiling untouched", () => {
    const payload = payloadWith({});

    expect(reduceWebhookEventPayloadVersion2(payload)).toEqual(payload);
  });

  it("removes the Diagnostic Trail first and names it", () => {
    const reduced = reduceWebhookEventPayloadVersion2(
      payloadWith({ trail: "x".repeat(CEILING) }),
    );

    expect(reduced.omitted).toEqual(["diagnostic_trail"]);
    expect(reduced.data.feedback).toMatchObject({
      diagnostic_trail: null,
      metadata: { source: "widget" },
    });
  });

  it("removes the metadata next, then the transcript sentences, in that order", () => {
    const reduced = reduceWebhookEventPayloadVersion2(
      payloadWith({
        // With the sentences, still over the ceiling; without, under it.
        description: "x".repeat(Math.ceil(CEILING * 0.5)),
        trail: "x".repeat(LARGE),
        metadata: "x".repeat(LARGE),
        sentence: "x".repeat(LARGE),
      }),
    );

    expect(reduced.omitted).toEqual([
      "diagnostic_trail",
      "metadata",
      "recording.transcript.sentences",
    ]);
    expect(reduced.data.feedback).toMatchObject({
      recording: { transcript: { sentences: [] } },
    });
    expect(bytes(reduced)).toBeLessThanOrEqual(CEILING);
  });

  it("skips a stage with nothing to remove", () => {
    const reduced = reduceWebhookEventPayloadVersion2(
      payloadWith({ trail: null, metadata: "x".repeat(CEILING) }),
    );

    expect(reduced.omitted).toEqual(["metadata"]);
  });

  it("keeps only the id, the Status and the dashboard link when nothing else fits, named feedback", () => {
    const reduced = reduceWebhookEventPayloadVersion2(
      payloadWith({ description: "x".repeat(CEILING) }),
    );

    expect(reduced.omitted).toEqual(["feedback"]);
    expect(reduced.data.feedback).toEqual({
      id: "feedback_1",
      status: "new",
      dashboard_url: "https://app.example.com/inbox?feedbackId=feedback_1",
    });
    expect(reduced.actor).toEqual({
      type: "reviewer",
      reviewer: { id: "reviewer_1", name: "Dana" },
    });
  });

  describe("comment.created", () => {
    it("keeps the Comment whole while the Feedback is reduced", () => {
      const reduced = reduceWebhookEventPayloadVersion2(
        commentPayloadWith({ description: "x".repeat(CEILING) }),
      );

      expect(reduced.omitted).toEqual(["feedback"]);
      expect(reduced.data).toMatchObject({
        comment: { id: "comment_1", body: "Fixed on staging." },
        feedback: { id: "feedback_1", status: "new" },
      });
    });

    it("keeps the Comment through every Feedback stage", () => {
      const reduced = reduceWebhookEventPayloadVersion2(
        commentPayloadWith({
          trail: "x".repeat(LARGE),
          commentBody: "y".repeat(Math.ceil(CEILING * 0.5)),
        }),
      );

      expect(reduced.omitted).toEqual(["diagnostic_trail"]);
      expect(reduced.data).toMatchObject({
        comment: { body: "y".repeat(Math.ceil(CEILING * 0.5)) },
      });
    });

    it("removes the Comment last, leaving its id, Feedback and visibility, named comment", () => {
      const reduced = reduceWebhookEventPayloadVersion2(
        commentPayloadWith({ commentBody: "y".repeat(CEILING) }),
      );

      expect(reduced.omitted).toEqual(["feedback", "comment"]);
      expect(reduced.data).toEqual({
        comment: {
          id: "comment_1",
          feedback_id: "feedback_1",
          visibility: "internal",
        },
        feedback: {
          id: "feedback_1",
          status: "new",
          dashboard_url: "https://app.example.com/inbox?feedbackId=feedback_1",
        },
      });
      expect(bytes(reduced)).toBeLessThanOrEqual(CEILING);
    });
  });
});
