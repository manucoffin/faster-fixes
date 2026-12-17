import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CommentRead } from "@/app/_domains/feedback";
import { serializeComment } from "@/server/api-v2/routes/comment-schema";
import { serializeFeedback } from "@/server/api-v2/routes/feedback-schema";

import {
  type ApiFeedbackRead,
  buildNarratedFeedbackRead,
  buildPageFeedbackRead,
  buildVideoFeedbackRead,
} from "./_api-feedback-read-fixtures";
import { buildWebhookEventPayloadVersion2 } from "./build-webhook-event-payload-version-2";

const BASE_URL = "https://app.example.com";
const OCCURRED_AT = new Date(Date.UTC(2026, 11, 4, 11, 59));
const REVIEWER = {
  type: "reviewer" as const,
  reviewer: { id: "reviewer_1", name: "Dana" },
};

// The API's own answer, as a token holding `comments:reply` reads it, so the
// Feedback link is set and its neutralisation is proven.
function readAsApi(read: ApiFeedbackRead) {
  return serializeFeedback(read, { withFeedbackLink: true, baseUrl: BASE_URL });
}

function build(
  read: ApiFeedbackRead,
  actor: Parameters<
    typeof buildWebhookEventPayloadVersion2
  >[0]["actor"] = REVIEWER,
) {
  return buildWebhookEventPayloadVersion2({
    feedback: readAsApi(read),
    organizationId: "org_1",
    actor,
    event: { id: "evt_1", type: "feedback.created", occurredAt: OCCURRED_AT },
  });
}

describe("buildWebhookEventPayloadVersion2", () => {
  // The API signs the Feedback link the payload then drops.
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("publishes a page Feedback in an envelope naming the Reviewer", () => {
    expect(build(buildPageFeedbackRead())).toEqual({
      id: "evt_1",
      type: "feedback.created",
      created_at: "2026-12-04T11:59:00.000Z",
      organization: { id: "org_1" },
      project: { id: "project_1", name: "Storefront" },
      actor: { type: "reviewer", reviewer: { id: "reviewer_1", name: "Dana" } },
      data: {
        feedback: {
          id: "feedback_1",
          status: "new",
          description: "The submit button does nothing",
          project: { id: "project_1", name: "Storefront" },
          reviewer: { id: "reviewer_1", name: "Dana" },
          video_id: null,
          page_url: "https://client.test/checkout",
          selection: null,
          selector: "#submit",
          click_x: 12,
          click_y: 34,
          viewport_width: 1280,
          viewport_height: 800,
          browser_name: "Chrome",
          browser_version: "120",
          os: "macOS",
          screenshot_url: "https://assets.example.test/screenshot?signed",
          metadata: { source: "widget" },
          diagnostic_trail: {
            console: [
              {
                level: "error",
                message: "Uncaught TypeError",
                occurred_at: "2026-12-04T11:57:00.000Z",
                count: 1,
              },
            ],
            network: [],
            left_out: null,
          },
          custom_metadata: { plan: "pro" },
          recording: null,
          attachments: [
            {
              id: "attachment_1",
              filename: "brief.pdf",
              content_type: "application/pdf",
              size: 182044,
              status: "ready",
              feedback_id: "feedback_1",
              comment_id: null,
              url: null,
              url_expires_at: null,
              created_at: "2026-12-04T11:58:00.000Z",
              updated_at: "2026-12-04T11:58:00.000Z",
            },
          ],
          assignee: "member_1",
          labels: ["label_1"],
          priority: "high",
          due_date: "2026-12-20",
          awaiting_reply: false,
          awaiting_reply_since: null,
          feedback_link: null,
          dashboard_url: "https://app.example.com/inbox?feedbackId=feedback_1",
          created_at: "2026-12-04T11:58:00.000Z",
          updated_at: "2026-12-04T11:59:00.000Z",
        },
      },
      omitted: [],
    });
  });

  it("publishes a Feedback on a Video with its Selection and its Video page link", () => {
    expect(build(buildVideoFeedbackRead())).toEqual({
      id: "evt_1",
      type: "feedback.created",
      created_at: "2026-12-04T11:59:00.000Z",
      organization: { id: "org_1" },
      project: { id: "project_1", name: "Storefront" },
      actor: {
        type: "reviewer",
        reviewer: { id: "reviewer_1", name: "Dana" },
      },
      data: {
        feedback: {
          id: "feedback_2",
          status: "new",
          description: "The logo flickers here",
          project: { id: "project_1", name: "Storefront" },
          reviewer: { id: "reviewer_1", name: "Dana" },
          video_id: "video_1",
          page_url: null,
          selection: {
            start_ms: 4200,
            end_ms: null,
            point: { x: 0.5, y: 0.25 },
            area: null,
          },
          selector: null,
          click_x: null,
          click_y: null,
          viewport_width: null,
          viewport_height: null,
          browser_name: null,
          browser_version: null,
          os: null,
          screenshot_url: null,
          metadata: null,
          diagnostic_trail: null,
          custom_metadata: null,
          recording: null,
          attachments: [],
          assignee: null,
          labels: [],
          priority: null,
          due_date: null,
          awaiting_reply: false,
          awaiting_reply_since: null,
          feedback_link: null,
          dashboard_url:
            "https://app.example.com/videos/video_1?feedbackId=feedback_2",
          created_at: "2026-12-04T11:58:00.000Z",
          updated_at: "2026-12-04T11:59:00.000Z",
        },
      },
      omitted: [],
    });
  });

  it("publishes a narrated Recording with its whole transcript and no link to its file", () => {
    const payload = build(buildNarratedFeedbackRead());

    expect(payload.data.feedback.recording).toEqual({
      form: "narrated",
      duration_ms: 12000,
      readable: true,
      started_at: "2026-12-04T11:56:00.000Z",
      ended_at: "2026-12-04T11:56:12.000Z",
      steps: [
        {
          type: "click",
          occurred_at: "2026-12-04T11:56:05.000Z",
          offset_ms: -7000,
          label: "Save",
          selector: "#save",
          detail: null,
          gap_ms: null,
        },
      ],
      url: null,
      transcript: {
        state: "ready",
        language: "en",
        sentences: [
          {
            text: "The save button does nothing.",
            started_at: "2026-12-04T11:56:02.000Z",
            ended_at: "2026-12-04T11:56:06.000Z",
          },
        ],
      },
    });
    expect(payload.data.feedback.awaiting_reply).toBe(true);
    expect(payload.data.feedback.awaiting_reply_since).toBe(
      "2026-12-04T12:00:00.000Z",
    );
  });

  it("names the token, with its id and name, for a Feedback created through the API", () => {
    const actor = {
      type: "api" as const,
      token: { id: "token_1", name: "Release bot" },
    };

    expect(build(buildPageFeedbackRead(), actor).actor).toEqual({
      type: "api",
      token: { id: "token_1", name: "Release bot" },
    });
  });

  it.each([
    ["a page Feedback", buildPageFeedbackRead],
    ["a Feedback on a Video", buildVideoFeedbackRead],
    ["a narrated Recording", buildNarratedFeedbackRead],
  ])(
    "holds %s equal to the API's but for the four values a payload neutralises",
    (_case, buildRead) => {
      const read = buildRead();
      const api = readAsApi(read);
      const published = build(read).data.feedback;

      expect(published).toEqual({
        ...api,
        // Signed for seven days by the publication: the API's read of it.
        screenshot_url: api.screenshot_url,
        attachments: api.attachments.map((attachment) => ({
          ...attachment,
          url: null,
          url_expires_at: null,
        })),
        recording: api.recording && { ...api.recording, url: null },
        feedback_link: null,
      });
    },
  );

  describe("feedback.updated", () => {
    const TOKEN = {
      type: "api" as const,
      token: { id: "token_1", name: "Release bot" },
    };

    function buildUpdated(
      changes: Extract<
        Parameters<typeof buildWebhookEventPayloadVersion2>[0]["event"],
        { type: "feedback.updated" }
      >["changes"],
      labelIds?: string[],
    ) {
      return buildWebhookEventPayloadVersion2({
        feedback: readAsApi(buildPageFeedbackRead()),
        organizationId: "org_1",
        actor: TOKEN,
        event: {
          id: "evt_2",
          type: "feedback.updated",
          occurredAt: OCCURRED_AT,
          changes,
          labelIds,
        },
      });
    }

    it("publishes the Feedback and only what changed, naming the token", () => {
      const payload = buildUpdated(
        {
          priority: { from: "high", to: "urgent" },
          labels: { added: ["label_2"], removed: ["label_1"] },
        },
        ["label_2"],
      );

      expect(payload).toMatchObject({
        id: "evt_2",
        type: "feedback.updated",
        created_at: "2026-12-04T11:59:00.000Z",
        organization: { id: "org_1" },
        project: { id: "project_1", name: "Storefront" },
        actor: {
          type: "api",
          token: { id: "token_1", name: "Release bot" },
        },
        omitted: [],
      });
      expect(Object.keys(payload.data)).toEqual(["feedback", "changes"]);
      expect(payload.data).toMatchObject({
        changes: {
          priority: { from: "high", to: "urgent" },
          labels: { added: ["label_2"], removed: ["label_1"] },
        },
      });
    });

    it("carries the values the write set, even if the Feedback changed again since", () => {
      // The row read at publication still holds assignee `member_1`,
      // Priority `high`, due date `2026-12-20` and Label `label_1`.
      const payload = buildUpdated(
        {
          assignee: { from: "member_1", to: null },
          priority: { from: "high", to: "low" },
          due_date: { from: "2026-12-20", to: "2027-01-05" },
          labels: { added: ["label_2"], removed: ["label_1"] },
          awaiting_reply: { from: true, to: false },
        },
        ["label_2", "label_3"],
      );
      const api = readAsApi(buildPageFeedbackRead());

      expect(payload.data.feedback).toEqual({
        ...api,
        assignee: null,
        priority: "low",
        due_date: "2027-01-05",
        labels: ["label_2", "label_3"],
        awaiting_reply: false,
        awaiting_reply_since: null,
        attachments: api.attachments.map((attachment) => ({
          ...attachment,
          url: null,
          url_expires_at: null,
        })),
        feedback_link: null,
      });
    });

    it("leaves the fields it did not change as the Feedback holds them", () => {
      const payload = buildUpdated({
        awaiting_reply: { from: true, to: false },
      });

      expect(payload.data.feedback).toMatchObject({
        assignee: "member_1",
        labels: ["label_1"],
        priority: "high",
        due_date: "2026-12-20",
        awaiting_reply: false,
      });
      expect(payload.data).toMatchObject({
        changes: { awaiting_reply: { from: true, to: false } },
      });
    });
  });

  describe("comment.created", () => {
    // The API's own read of a Comment, its Attachment signed for 5 minutes.
    function buildCommentRead(
      overrides: Partial<CommentRead> = {},
    ): CommentRead {
      return {
        id: "comment_1",
        feedbackId: "feedback_1",
        visibility: "reviewer",
        body: "Could you try again on the staging site?",
        author: {
          kind: "user",
          id: "member_1",
          name: "Alex Martin",
          clientName: null,
        },
        attachments: [
          {
            id: "attachment_2",
            filename: "trace.har",
            contentType: "application/json",
            size: 2048,
            state: "ready",
            feedbackId: "feedback_1",
            commentId: "comment_1",
            url: "https://assets.example.test/trace.har?signed",
            urlExpiresAt: new Date(Date.UTC(2026, 11, 4, 12, 5)),
            createdAt: new Date(Date.UTC(2026, 11, 4, 11, 59)),
            updatedAt: new Date(Date.UTC(2026, 11, 4, 11, 59)),
          },
        ],
        editedAt: null,
        notifiedAt: null,
        createdAt: new Date(Date.UTC(2026, 11, 4, 11, 59)),
        updatedAt: new Date(Date.UTC(2026, 11, 4, 11, 59)),
        ...overrides,
      };
    }

    function buildCommentCreated(
      comment: CommentRead,
      actor: Parameters<typeof buildWebhookEventPayloadVersion2>[0]["actor"],
    ) {
      return buildWebhookEventPayloadVersion2({
        feedback: readAsApi(buildPageFeedbackRead()),
        organizationId: "org_1",
        actor,
        event: {
          id: "evt_1",
          type: "comment.created",
          occurredAt: OCCURRED_AT,
          comment: serializeComment(comment),
        },
      });
    }

    it.each([
      [
        "a Member's Reply",
        { kind: "user", id: "member_1", name: "Alex Martin", clientName: null },
        "reviewer",
        {
          type: "user",
          user: { id: "member_1", name: "Alex Martin" },
          client: null,
        },
      ],
      [
        "a Member's Reply through an MCP connection",
        {
          kind: "user",
          id: "member_1",
          name: "Alex Martin",
          clientName: "Claude Code",
        },
        "reviewer",
        {
          type: "user",
          user: { id: "member_1", name: "Alex Martin" },
          client: { name: "Claude Code" },
        },
      ],
      [
        "a token's Internal note",
        { kind: "api", id: "token_1", name: "Release bot" },
        "internal",
        { type: "api", token: { id: "token_1", name: "Release bot" } },
      ],
      [
        "the Reviewer's Reply",
        { kind: "reviewer", id: "reviewer_1", name: "Dana" },
        "reviewer",
        { type: "reviewer", reviewer: { id: "reviewer_1", name: "Dana" } },
      ],
    ] as const)(
      "publishes %s with the whole Feedback",
      (_case, author, visibility, actor) => {
        const payload = buildCommentCreated(
          buildCommentRead({ author, visibility }),
          actor,
        );

        expect(payload).toEqual({
          id: "evt_1",
          type: "comment.created",
          created_at: "2026-12-04T11:59:00.000Z",
          organization: { id: "org_1" },
          project: { id: "project_1", name: "Storefront" },
          actor,
          data: {
            comment: {
              id: "comment_1",
              feedback_id: "feedback_1",
              visibility,
              body: "Could you try again on the staging site?",
              author: actor,
              attachments: [
                {
                  id: "attachment_2",
                  filename: "trace.har",
                  content_type: "application/json",
                  size: 2048,
                  status: "ready",
                  feedback_id: "feedback_1",
                  comment_id: "comment_1",
                  url: null,
                  url_expires_at: null,
                  created_at: "2026-12-04T11:59:00.000Z",
                  updated_at: "2026-12-04T11:59:00.000Z",
                },
              ],
              edited_at: null,
              notified_at: null,
              created_at: "2026-12-04T11:59:00.000Z",
              updated_at: "2026-12-04T11:59:00.000Z",
            },
            feedback: build(buildPageFeedbackRead()).data.feedback,
          },
          omitted: [],
        });
      },
    );

    it("holds the Comment equal to the API's but for its Attachment links", () => {
      const comment = serializeComment(buildCommentRead());

      const payload = buildCommentCreated(buildCommentRead(), REVIEWER);

      expect(payload.data).toMatchObject({
        comment: {
          ...comment,
          attachments: comment.attachments.map((attachment) => ({
            ...attachment,
            url: null,
            url_expires_at: null,
          })),
        },
      });
    });
  });
});
