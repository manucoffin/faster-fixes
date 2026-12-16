import { describe, expect, it } from "vitest";
import { buildTestWebhookEventVersion2Input } from "./build-test-webhook-event-version-2-input";
import { buildWebhookEventPayloadVersion2 } from "./build-webhook-event-payload-version-2";

const BASE_URL = "https://app.example.com";
const NOW = new Date("2026-03-04T05:06:07.000Z");

function build(
  type: "feedback.created" | "feedback.status_changed" | "comment.created",
) {
  // The body as a receiver reads it: JSON text, parsed.
  return JSON.parse(
    JSON.stringify(
      buildWebhookEventPayloadVersion2(
        buildTestWebhookEventVersion2Input({
          type,
          id: "evt_test_1",
          organizationId: "org_1",
          baseUrl: BASE_URL,
          now: NOW,
        }),
      ),
    ),
  ) as {
    actor: unknown;
    data: Record<string, unknown> & { feedback: Record<string, unknown> };
  } & Record<string, unknown>;
}

// A page Feedback has no Video, and a payload never publishes a link that
// expires or the secret Feedback link.
const NULL_BY_NATURE = ["video_id", "selection", "feedback_link"];

describe("buildTestWebhookEventVersion2Input", () => {
  it("fills every key of the Feedback a no-code tool maps", () => {
    const { feedback } = build("feedback.created").data;

    const nullKeys = Object.entries(feedback)
      .filter(([, value]) => value === null)
      .map(([key]) => key);
    expect(nullKeys.sort()).toEqual([...NULL_BY_NATURE].sort());
    expect(feedback).toMatchObject({
      assignee: "member_sample",
      labels: ["label_sample"],
      priority: "high",
      due_date: "2026-03-11",
      awaiting_reply: true,
      screenshot_url: "https://app.example.com/logo.png",
      dashboard_url: "https://app.example.com/inbox?feedbackId=feedback_sample",
    });
  });

  it("carries the endpoint's Organization in the envelope", () => {
    expect(build("feedback.created")).toMatchObject({
      id: "evt_test_1",
      type: "feedback.created",
      created_at: "2026-03-04T05:06:07.000Z",
      organization: { id: "org_1" },
      project: { id: "project_sample", name: "Sample project" },
      omitted: [],
    });
  });

  it("names the Reviewer as the Actor of a submitted Feedback", () => {
    expect(build("feedback.created").actor).toEqual({
      type: "reviewer",
      reviewer: { id: "reviewer_sample", name: "Sample Reviewer" },
    });
  });

  it("names a Member as the Actor of a Status change, with both Statuses", () => {
    const payload = build("feedback.status_changed");

    expect(payload.actor).toEqual({
      type: "user",
      user: { id: "member_sample", name: "Sample Member" },
    });
    expect(payload.data.feedback.status).toBe("in_progress");
    expect(payload.data.previous_status).toBe("new");
  });

  it("sends a Reply of the Reviewer with every key of the Comment filled", () => {
    const payload = build("comment.created");
    const comment = payload.data.comment as Record<string, unknown>;

    expect(payload.actor).toEqual({
      type: "reviewer",
      reviewer: { id: "reviewer_sample", name: "Sample Reviewer" },
    });
    // Never edited, and a Reply of the Reviewer is never notified to them.
    const nullKeys = Object.entries(comment)
      .filter(([, value]) => value === null)
      .map(([key]) => key);
    expect(nullKeys.sort()).toEqual(["edited_at", "notified_at"]);
    expect(comment).toMatchObject({
      feedback_id: "feedback_sample",
      visibility: "reviewer",
      author: payload.actor,
      attachments: [
        { filename: "console.png", url: null, url_expires_at: null },
      ],
    });
    expect(payload.data.feedback).toMatchObject({
      id: "feedback_sample",
      awaiting_reply: true,
    });
  });
});
